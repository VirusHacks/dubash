import Ionicons from "@expo/vector-icons/Ionicons";
import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";
import { Contact, ContactField, getPermissionsAsync } from "expo-contacts";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, SectionList, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { startCall } from "../../call/callController";
import { Avatar, Button, ErrorText } from "../../components/ui";
import { api, type Match } from "../../lib/api";
import { languageLabel } from "../../lib/languages";
import { contactNumbers } from "../../lib/phone";
import { colors, radius, space, type } from "../../theme";

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "";
const CHUNK = 2000; // backend/api limit per request

interface Row {
  key: string;
  name: string;
  phone: string; // E.164 (shown for invites only; never sent to the server)
  match?: Match;
}

async function loadRows(): Promise<Row[]> {
  const details = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES] as const);
  const byHash = new Map<string, Row>();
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
      const row = byHash.get(m.hash);
      if (row) row.match = m;
    }
  }
  return [...byHash.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function invite(row: Row) {
  const text = `Let's talk — you in your language, me in mine. Join me on Dubash: ${WEB_URL}`;
  const wa = `whatsapp://send?phone=${row.phone.replace("+", "")}&text=${encodeURIComponent(text)}`;
  Linking.openURL(wa).catch(() => Share.share({ message: text }));
}

export default function Calls() {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [query, setQuery] = useState("");
  const [calling, setCalling] = useState<string | null>(null);

  const load = useCallback(async () => {
    const granted = (await getPermissionsAsync()).status === "granted";
    setNeedsPermission(!granted);
    setError(null);
    if (!granted) return setRows([]);
    try {
      setRows(await loadRows());
    } catch (e) {
      setError((e as Error).message);
      setRows([]);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (rows ?? []).filter((r) => !q || r.name.toLowerCase().includes(q) || r.phone.includes(q));
    return [
      { title: "On Dubash", data: list.filter((r) => r.match) },
      { title: "Invite to Dubash", data: list.filter((r) => !r.match) },
    ].filter((sec) => sec.data.length > 0);
  }, [rows, query]);

  async function call(row: Row, video: boolean) {
    if (!row.match || calling) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setCalling(row.key);
    setError(null);
    try {
      await startCall(row.match, video);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCalling(null);
    }
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.lg }]}>
      <Text style={[type.display, styles.pad]}>Calls</Text>
      <View style={[styles.search, styles.padMargin]}>
        <Ionicons name="search" size={18} color={colors.faint} />
        <TextInput style={styles.searchInput} placeholder="Search contacts" placeholderTextColor={colors.faint} value={query} onChangeText={setQuery} />
      </View>
      {error && <View style={styles.pad}><ErrorText>{error}</ErrorText></View>}
      {needsPermission ? (
        <View style={[styles.pad, styles.empty]}>
          <Ionicons name="people-circle-outline" size={64} color={colors.faint} />
          <Text style={[type.body, { textAlign: "center" }]}>Allow contacts to see who’s on Dubash. Numbers are hashed on your phone.</Text>
          <Button label="Allow contacts" onPress={() => router.push("/permissions")} />
        </View>
      ) : rows === null ? (
        <ActivityIndicator style={{ marginTop: space.xxl }} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(r) => r.key}
          onRefresh={load}
          refreshing={false}
          contentContainerStyle={{ paddingBottom: space.xxl }}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => <Text style={[type.label, styles.section]}>{section.title}</Text>}
          ListEmptyComponent={<Text style={[type.body, styles.pad]}>No contacts with phone numbers yet.</Text>}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Avatar name={item.name} />
              <View style={{ flex: 1 }}>
                <Text style={type.heading} numberOfLines={1}>{item.name}</Text>
                <Text style={type.small} numberOfLines={1}>
                  {item.match ? `Speaks ${languageLabel(item.match.lang)}` : item.phone}
                </Text>
              </View>
              {item.match ? (
                calling === item.key ? (
                  <ActivityIndicator />
                ) : (
                  <View style={styles.actions}>
                    <Pressable accessibilityLabel={`Voice call ${item.name}`} style={styles.iconBtn} onPress={() => call(item, false)}>
                      <Ionicons name="call" size={20} color={colors.teal} />
                    </Pressable>
                    <Pressable accessibilityLabel={`Video call ${item.name}`} style={styles.iconBtn} onPress={() => call(item, true)}>
                      <Ionicons name="videocam" size={21} color={colors.teal} />
                    </Pressable>
                  </View>
                )
              ) : (
                <Pressable style={styles.invite} onPress={() => invite(item)}>
                  <Text style={styles.inviteText}>Invite</Text>
                </Pressable>
              )}
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, gap: space.md },
  pad: { paddingHorizontal: space.xl },
  padMargin: { marginHorizontal: space.xl },
  search: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: space.lg },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 16, color: colors.fg },
  empty: { alignItems: "center", gap: space.lg, marginTop: space.xxl },
  section: { paddingHorizontal: space.xl, marginTop: space.lg, marginBottom: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xl, paddingVertical: 10 },
  actions: { flexDirection: "row", gap: space.sm },
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.tealSoft, alignItems: "center", justifyContent: "center" },
  invite: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 14 },
  inviteText: { color: colors.fg, fontWeight: "600" },
});
