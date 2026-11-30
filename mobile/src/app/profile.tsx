import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { LanguageList } from "../components/LanguageList";
import { Body, Button, colors, ErrorText, Screen, Title } from "../components/ui";
import { api } from "../lib/api";
import { useSession } from "../lib/session";

export default function ProfileScreen() {
  const s = useSession();
  const [name, setName] = useState(s.profile?.name ?? "");
  const [lang, setLang] = useState(s.profile?.lang ?? "en");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      s.setProfile(await api.saveProfile(name.trim(), lang));
      router.replace("/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>About you</Title>
      <TextInput style={styles.input} placeholder="Your name" value={name} onChangeText={setName} maxLength={60} />
      <Body>I speak and want to hear:</Body>
      <View style={{ flex: 1 }}>
        <LanguageList value={lang} onChange={setLang} />
      </View>
      <ErrorText>{error}</ErrorText>
      <Button label="Continue" onPress={save} busy={busy} disabled={!name.trim()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
    backgroundColor: "#fff",
  },
});
