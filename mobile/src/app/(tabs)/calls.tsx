import Ionicons from "@expo/vector-icons/Ionicons";
import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";
import { Contact, ContactField, getPermissionsAsync } from "expo-contacts";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, SectionList, Share, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { startCall } from "../../call/callController";
import { Avatar, Button, ErrorText, Row, T } from "../../components/ui";
import { api, type Match, type Peer } from "../../lib/api";
import { languageLabel } from "../../lib/languages";
import { contactNumbers } from "../../lib/phone";
import { useRecents, type Recent } from "../../lib/recents";
import { colors, fonts, radius, space } from "../../theme";

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "";
const CHUNK = 2000; // backend/api limit per request

type Item = { kind: "recent"; r: Recent } | { kind: "person" | "invite"; p: Person };

interface Person {
  key: string;
  name: string;
  phone: string; // E.164, shown for invites only; never sent to the server
  match?: Match;
}

async function loadPeople(): Promise<Person[]> {
  const details = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES] as const);
  const byHash = new Map<string, Person>();
  for (const c of details) {
    for (const e164 of contactNumbers((c.phones ?? []).map((p) => p.number))) {
      const hash = await digestStringAsync(CryptoDigestAlgorithm.SHA256, e164);
      if (!byHash.has(hash)) byHash.set(hash, { key: hash, name: c.fullName || e164, phone: e164 });
    }
  }
  const hashes = [...byHash.keys()];
  for (let i = 0; i < hashes.length; i += CHUNK) {
    const { matches } = await api.matchContacts(hashes.slice(i, i + CHUNK));
    for (const m of matches) {
      const p = byHash.get(m.hash);
      if (p) p.match = m;
    }
  }
  return [...byHash.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function invite(p: Person) {
  const text = `Let’s talk, you in your language and me in mine. Join me on Dubash: ${WEB_URL}`;
  const wa = `whatsapp://send?phone=${p.phone.replace("+", "")}&text=${encodeURIComponent(text)}`;
  Linking.openURL(wa).catch(() => Share.share({ message: text }));
}

function when(at: number): string {
  const d = new Date(at);
  const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (days === 0) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

function recentSubtitle(r: Recent): string {
  const kind = r.video ? "Video" : "Voice";
  const what = {
    answered: r.direction === "out" ? "Outgoing" : "Incoming",
    declined: r.direction === "out" ? "Declined" : "Missed",
    "no-answer": "No answer",
    cancelled: "Cancelled",
  }[r.outcome];
  const mins = r.durationMs ? ` · ${Math.max(1, Math.round(r.durationMs / 60000))} min` : "";
  return `${what} ${kind.toLowerCase()} call${mins}`;
}

export default function Calls() {
  const insets = useSafeAreaInsets();
  const recents = useRecents();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [query, setQuery] = useState("");
  const [calling, setCalling] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | "voice" | "video">(null);

  const load = useCallback(async () => {
    const granted = (await getPermissionsAsync()).status === "granted";
    setNeedsPermission(!granted);
    setError(null);
    if (!granted) return setPeople([]);
    try {
      setPeople(await loadPeople());
    } catch (e) {
      setError((e as Error).message);
      setPeople([]);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const onDubash = useMemo(() => (people ?? []).filter((p) => p.match), [people]);

  const sections = useMemo((): { key: string; title: string; data: Item[] }[] => {
    const q = query.trim().toLowerCase();
    const match = (name: string, phone = "") => !q || name.toLowerCase().includes(q) || phone.includes(q);
    return [
      { key: "recents", title: "Recents", data: recents.filter((r) => match(r.peer.name)).slice(0, 12).map((r): Item => ({ kind: "recent", r })) },
      { key: "dubash", title: "On Dubash", data: onDubash.filter((p) => match(p.name, p.phone)).map((p): Item => ({ kind: "person", p })) },
      { key: "invite", title: "Invite to Dubash", data: (people ?? []).filter((p) => !p.match && match(p.name, p.phone)).map((p): Item => ({ kind: "invite", p })) },
    ].filter((s) => s.data.length > 0);
  }, [recents, onDubash, people, query]);

  async function call(peer: Peer, video: boolean, key: string) {
    if (calling) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setPicker(null);
    setCalling(key);
    setError(null);
    try {
      await startCall(peer, video);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCalling(null);
    }
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.md }]}>
      <SectionList<Item, { key: string; title: string; data: Item[] }>
        sections={sections}
        keyExtractor={(item) => (item.kind === "recent" ? `r-${item.r.id}` : `${item.kind}-${item.p.key}`)}
        onRefresh={load}
        refreshing={false}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: space.xxl }}
        ListHeaderComponent={
          <View style={styles.header}>
            <T v="largeTitle">Calls</T>
            <View style={styles.newRow}>
              <Button kind="call" icon="call" label="Voice call" onPress={() => setPicker("voice")} style={{ flex: 1 }} />
              <Button kind="primary" icon="videocam" label="Video call" onPress={() => setPicker("video")} style={{ flex: 1 }} />
            </View>
            <View style={styles.search}>
              <Ionicons name="search" size={18} color={colors.faint} />
              <TextInput style={styles.searchInput} placeholder="Search" placeholderTextColor={colors.faint} value={query} onChangeText={setQuery} />
            </View>
            <ErrorText>{error}</ErrorText>
            {needsPermission && (
              <View style={styles.empty}>
                <Ionicons name="people-circle-outline" size={56} color={colors.faint} />
                <T v="body" style={{ textAlign: "center" }}>Allow contacts to see who’s on Dubash. Numbers are matched on your phone.</T>
                <Button label="Allow contacts" onPress={() => router.push("/permissions")} />
              </View>
            )}
            {people === null && <ActivityIndicator style={{ marginTop: space.xl }} />}
          </View>
        }
        renderSectionHeader={({ section }) => <T v="section" style={styles.sectionTitle}>{section.title}</T>}
        renderItem={({ item, index, section }) => {
          const last = index === section.data.length - 1;
          const first = index === 0;
          const wrap = [styles.groupRow, first && styles.groupFirst, last && styles.groupLast];
          if (item.kind === "recent") {
            const r = item.r;
            const missed = r.outcome !== "answered" && r.direction === "in";
            return (
              <View style={wrap}>
                <Row
                  left={<Avatar name={r.peer.name} size={40} />}
                  title={r.peer.name}
                  subtitle={recentSubtitle(r)}
                  onPress={() => call(r.peer, r.video, `r-${r.id}`)}
                  right={
                    <View style={styles.recentRight}>
                      <T v="small" style={missed ? { color: colors.danger } : undefined}>{when(r.at)}</T>
                      <Ionicons name={r.video ? "videocam-outline" : "call-outline"} size={18} color={colors.indigo} />
                    </View>
                  }
                  last={last}
                />
              </View>
            );
          }
          const p = item.p;
          if (item.kind === "person" && p.match) {
            const m = p.match;
            return (
              <View style={wrap}>
                <Row
                  left={<Avatar name={p.name} size={40} />}
                  title={p.name}
                  subtitle={`Speaks ${languageLabel(m.lang)}`}
                  right={
                    calling === p.key ? (
                      <ActivityIndicator />
                    ) : (
                      <View style={styles.actions}>
                        <Pressable accessibilityLabel={`Voice call ${p.name}`} style={styles.iconBtn} onPress={() => call(m, false, p.key)}>
                          <Ionicons name="call" size={18} color={colors.green} />
                        </Pressable>
                        <Pressable accessibilityLabel={`Video call ${p.name}`} style={styles.iconBtn} onPress={() => call(m, true, p.key)}>
                          <Ionicons name="videocam" size={19} color={colors.green} />
                        </Pressable>
                      </View>
                    )
                  }
                  last={last}
                />
              </View>
            );
          }
          return (
            <View style={wrap}>
              <Row
                left={<Avatar name={p.name} size={40} />}
                title={p.name}
                subtitle={p.phone}
                right={
                  <Pressable onPress={() => invite(p)} style={styles.invite}>
                    <T v="label" style={{ color: colors.indigo }}>Invite</T>
                  </Pressable>
                }
                last={last}
              />
            </View>
          );
        }}
      />

      <Modal visible={picker !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicker(null)}>
        <View style={styles.sheet}>
          <View style={styles.sheetTop}>
            <T v="title">{picker === "video" ? "New video call" : "New voice call"}</T>
            <Pressable onPress={() => setPicker(null)}>
              <T v="heading" style={{ color: colors.indigo }}>Cancel</T>
            </Pressable>
          </View>
          {onDubash.length === 0 ? (
            <T v="body">None of your contacts are on Dubash yet. Invite them from the Calls list.</T>
          ) : (
            <View style={styles.sheetGroup}>
              {onDubash.map((p, i) => (
                <Row
                  key={p.key}
                  left={<Avatar name={p.name} size={40} />}
                  title={p.name}
                  subtitle={`Speaks ${languageLabel(p.match!.lang)}`}
                  onPress={() => call(p.match!, picker === "video", p.key)}
                  right={<Ionicons name={picker === "video" ? "videocam" : "call"} size={20} color={colors.green} />}
                  last={i === onDubash.length - 1}
                />
              ))}
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.grouped },
  header: { paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.sm },
  newRow: { flexDirection: "row", gap: space.md },
  search: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: "#E7EAEE", borderRadius: radius.md, paddingHorizontal: space.md },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 16, fontFamily: fonts.regular, color: colors.fg },
  empty: { alignItems: "center", gap: space.md, marginTop: space.lg },
  sectionTitle: { paddingHorizontal: space.lg + space.xs, marginTop: space.xl, marginBottom: space.sm },
  groupRow: { backgroundColor: colors.card, marginHorizontal: space.lg },
  groupFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  groupLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  recentRight: { flexDirection: "row", alignItems: "center", gap: space.sm },
  actions: { flexDirection: "row", gap: space.sm },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.greenSoft, alignItems: "center", justifyContent: "center" },
  invite: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.indigoSoft },
  sheet: { flex: 1, backgroundColor: colors.grouped, padding: space.lg, paddingTop: space.xl, gap: space.lg },
  sheetTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sheetGroup: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: "hidden" },
});
