import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";
import { Contact, ContactField, getPermissionsAsync } from "expo-contacts";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Pressable, SectionList, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { startCall } from "../call/callController";
import { Body, Button, colors, ErrorText, Screen, Title } from "../components/ui";
import { api, type Match } from "../lib/api";
import { languageLabel } from "../lib/languages";
import { contactNumbers } from "../lib/phone";
import { useSession } from "../lib/session";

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

export default function Contacts() {
  const s = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [calling, setCalling] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    if ((await getPermissionsAsync()).status !== "granted") {
      setRows([]);
      setError("Allow contacts access to see who's on Dubash.");
      return;
    }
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
    if (!row.match) return;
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
    <Screen style={{ gap: 12 }}>
      <View style={styles.header}>
        <Title>Calls</Title>
        <Pressable onPress={() => router.push("/profile")}>
          <Text style={styles.me}>
            {s.profile?.name} · {languageLabel(s.profile?.lang)}
          </Text>
        </Pressable>
      </View>
      <TextInput style={styles.search} placeholder="Search contacts" value={query} onChangeText={setQuery} />
      <ErrorText>{error}</ErrorText>
      {rows === null ? (
        <Body>Finding your contacts on Dubash…</Body>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(r) => r.key}
          onRefresh={load}
          refreshing={false}
          renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
          ListEmptyComponent={<Body>No contacts with phone numbers yet.</Body>}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.sub}>{item.match ? languageLabel(item.match.lang) : item.phone}</Text>
              </View>
              {item.match ? (
                <View style={styles.actions}>
                  <Text style={styles.action} onPress={() => call(item, false)}>
                    {calling === item.key ? "…" : "📞"}
                  </Text>
                  <Text style={styles.action} onPress={() => call(item, true)}>🎥</Text>
                </View>
              ) : (
                <Text style={styles.invite} onPress={() => invite(item)}>Invite</Text>
              )}
            </View>
          )}
        />
      )}
      {error?.startsWith("Allow contacts") && <Button label="Review permissions" onPress={() => router.push("/permissions")} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  me: { color: colors.muted, fontSize: 13 },
  search: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, backgroundColor: "#fff" },
  section: { marginTop: 16, marginBottom: 4, fontSize: 12, fontWeight: "700", color: colors.muted, textTransform: "uppercase", letterSpacing: 1 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  name: { fontSize: 16, color: colors.fg },
  sub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  actions: { flexDirection: "row", gap: 18 },
  action: { fontSize: 24 },
  invite: { color: colors.accent, fontWeight: "600" },
});
