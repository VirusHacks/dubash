import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";
import { Contact, ContactField, getPermissionsAsync } from "expo-contacts";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, SectionList, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { startCall } from "../../call/callController";
import { Icon } from "../../components/Icon";
import { Avatar, Button, EmptyState, IconButton, InlineMessage, Row, SearchField, Sheet, T } from "../../components/ui";
import { api, type Match, type Peer } from "../../lib/api";
import { isMissed, recentIcon, recentSubtitle, when } from "../../lib/callFormat";
import { getLanguage } from "../../lib/languages";
import { contactNumbers } from "../../lib/phone";
import { useRecents, type Recent } from "../../lib/recents";
import { colors, gutter, radius, space } from "../../theme";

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

/** "Speaks Tamil · தமிழ்" */
function speaks(code: string): string {
  const l = getLanguage(code);
  if (!l) return `Speaks ${code}`;
  return l.nativeName && l.nativeName !== l.name ? `Speaks ${l.name} · ${l.nativeName}` : `Speaks ${l.name}`;
}

export default function Calls() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ new?: string }>();
  const recents = useRecents();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [query, setQuery] = useState("");
  const [calling, setCalling] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | "voice" | "video">(null);

  // Home's "Voice call" / "Video call" tiles land here with ?new=voice|video.
  useEffect(() => {
    if (params.new !== "voice" && params.new !== "video") return;
    const kind = params.new;
    router.setParams({ new: undefined });
    void Promise.resolve().then(() => setPicker(kind));
  }, [params.new]);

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

  const searching = query.trim().length > 0;

  return (
    <View style={[styles.root, { paddingTop: insets.top + space[3] }]}>
      <SectionList<Item, { key: string; title: string; data: Item[] }>
        sections={sections}
        keyExtractor={(item) => (item.kind === "recent" ? `r-${item.r.id}` : `${item.kind}-${item.p.key}`)}
        onRefresh={load}
        refreshing={false}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: space[10] }}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <T v="title1" accessibilityRole="header">Calls</T>
            </View>
            <View style={styles.newRow}>
              <Button kind="accent" icon="phone" label="Voice call" onPress={() => setPicker("voice")} style={{ flex: 1 }} />
              <Button kind="primary" icon="video" label="Video call" onPress={() => setPicker("video")} style={{ flex: 1 }} />
            </View>
            <SearchField value={query} onChangeText={setQuery} placeholder="Search" />
            <InlineMessage tone="danger">{error}</InlineMessage>
            {needsPermission && (
              <EmptyState
                icon="contacts"
                title="See who’s on Dubash"
                body="Allow contacts to find the people you know. Numbers are matched on your phone using one-way codes, never uploaded."
                action={<Button label="Allow contacts" icon="checkCircle" onPress={() => router.push("/permissions")} style={{ alignSelf: "stretch", marginTop: space[2] }} />}
              />
            )}
            {people === null && (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.accent} />
                <T v="secondary">Finding your contacts on Dubash…</T>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          people !== null && !needsPermission ? (
            searching ? (
              <EmptyState icon="search" title="No matches" body={`Nobody called “${query.trim()}” in your contacts or recents.`} />
            ) : (
              <EmptyState icon="users" title="No contacts yet" body="When people you know join Dubash, they show up here." />
            )
          ) : undefined
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHead}>
            <T v="label" accessibilityRole="header">{section.title}</T>
            <T v="caption" style={{ color: colors.faint }}>{section.data.length}</T>
          </View>
        )}
        renderItem={({ item, index, section }) => {
          const last = index === section.data.length - 1;
          const first = index === 0;
          const wrap = [styles.groupRow, first && styles.groupFirst, last && styles.groupLast];
          if (item.kind === "recent") {
            const r = item.r;
            const missed = isMissed(r);
            return (
              <View style={wrap}>
                <Row
                  left={<Avatar name={r.peer.name} size={44} />}
                  title={r.peer.name}
                  titleStyle={missed ? { color: colors.danger } : undefined}
                  subtitle={recentSubtitle(r)}
                  onPress={() => call(r.peer, r.video, `r-${r.id}`)}
                  accessibilityLabel={`Call ${r.peer.name} back, ${recentSubtitle(r)}`}
                  right={
                    calling === `r-${r.id}` ? (
                      <ActivityIndicator color={colors.accent} />
                    ) : (
                      <View style={styles.recentRight}>
                        <View style={{ alignItems: "flex-end", gap: 2 }}>
                          <T v="caption" style={missed ? { color: colors.danger } : undefined}>{when(r.at)}</T>
                          <Icon name={recentIcon(r)} size={14} color={missed ? colors.danger : colors.faint} />
                        </View>
                        <Icon name={r.video ? "video" : "phone"} size={18} color={colors.accent} />
                      </View>
                    )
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
                  left={<Avatar name={p.name} size={44} />}
                  title={p.name}
                  subtitle={speaks(m.lang)}
                  right={
                    calling === p.key ? (
                      <ActivityIndicator color={colors.accent} />
                    ) : (
                      <View style={styles.actions}>
                        <IconButton icon="phone" label={`Voice call ${p.name}`} size={40} iconSize={18} onPress={() => call(m, false, p.key)} />
                        <IconButton icon="video" label={`Video call ${p.name}`} size={40} iconSize={18} onPress={() => call(m, true, p.key)} />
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
                left={<Avatar name={p.name} size={44} />}
                title={p.name}
                subtitle={p.phone}
                right={<Button label="Invite" icon="send" kind="secondary" small onPress={() => invite(p)} accessibilityLabel={`Invite ${p.name}`} />}
                last={last}
              />
            </View>
          );
        }}
      />

      <Sheet
        visible={picker !== null}
        onClose={() => setPicker(null)}
        title={picker === "video" ? "New video call" : "New voice call"}
        subtitle="Each of you hears the other in your own language."
      >
        {onDubash.length === 0 ? (
          <EmptyState
            icon="userPlus"
            title="No one on Dubash yet"
            body={needsPermission ? "Allow contacts to see who you can call." : "Invite your contacts from the Calls list; they can join from a link."}
          />
        ) : (
          <ScrollView style={styles.sheetGroup} contentContainerStyle={{ flexGrow: 0 }}>
            {onDubash.map((p, i) => (
              <Row
                key={p.key}
                left={<Avatar name={p.name} size={44} />}
                title={p.name}
                subtitle={speaks(p.match!.lang)}
                onPress={() => call(p.match!, picker === "video", p.key)}
                accessibilityLabel={`${picker === "video" ? "Video" : "Voice"} call ${p.name}`}
                right={
                  <View style={styles.sheetCall}>
                    <Icon name={picker === "video" ? "video" : "phone"} size={18} color={colors.white} />
                  </View>
                }
                last={i === onDubash.length - 1}
              />
            ))}
          </ScrollView>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: gutter, gap: space[4], paddingBottom: space[1] },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  newRow: { flexDirection: "row", gap: space[3] },
  loading: { alignItems: "center", gap: space[3], paddingVertical: space[8] },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: space[2], paddingHorizontal: gutter + space[1], marginTop: space[6], marginBottom: space[2] },
  groupRow: { backgroundColor: colors.surface, marginHorizontal: gutter, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  groupFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderTopWidth: StyleSheet.hairlineWidth },
  groupLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  recentRight: { flexDirection: "row", alignItems: "center", gap: space[3] },
  actions: { flexDirection: "row", gap: space[2] },
  sheetGroup: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, maxHeight: 460 },
  sheetCall: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
});
