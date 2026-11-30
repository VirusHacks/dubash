import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { LanguageList } from "../components/LanguageList";
import { Button, ErrorText, Screen } from "../components/ui";
import { api } from "../lib/api";
import { languageLabel } from "../lib/languages";
import { normalizePhone } from "../lib/phone";
import { useSession } from "../lib/session";
import { colors, radius, space, type, fonts } from "../theme";

export default function ProfileScreen() {
  const s = useSession();
  // Phone sign-in gives a verified number; Google sign-in needs the user to type one.
  const verifiedPhone = s.user?.phoneNumber ?? null;
  const [name, setName] = useState(s.profile?.name ?? s.user?.displayName ?? "");
  const [phone, setPhone] = useState(s.profile?.phone ?? "");
  const [lang, setLang] = useState(s.profile?.lang ?? "hi");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(s.profile);

  const phoneOk = Boolean(verifiedPhone || normalizePhone(phone));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      s.setProfile(await api.saveProfile(name.trim(), lang, verifiedPhone ? undefined : phone));
      if (editing && router.canGoBack()) router.back();
      else router.replace("/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Screen>
        <Text style={type.display}>{editing ? "Your profile" : "About you"}</Text>
        <TextInput style={styles.input} placeholder="Your name" value={name} onChangeText={setName} maxLength={60} />
        {verifiedPhone ? (
          <Text style={type.small}>Phone {verifiedPhone} (verified)</Text>
        ) : (
          <View style={{ gap: space.xs }}>
            <TextInput style={styles.input} placeholder="Your mobile number" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
            <Text style={type.small}>So your contacts can find and call you on Dubash.</Text>
          </View>
        )}
        <Text style={type.label}>I speak and want to hear · {languageLabel(lang)}</Text>
        <View style={styles.list}>
          <LanguageList value={lang} onChange={setLang} />
        </View>
        <ErrorText>{error}</ErrorText>
        <Button label={editing ? "Save" : "Continue"} onPress={save} busy={busy} disabled={!name.trim() || !phoneOk} />
        {editing && (
          <Pressable onPress={async () => { await s.signOutUser(); router.replace("/"); }}>
            <Text style={styles.signOut}>Sign out</Text>
          </Pressable>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 14, fontSize: 17, backgroundColor: colors.card },
  list: { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.xs },
  signOut: { textAlign: "center", color: colors.danger, fontFamily: fonts.semibold, padding: space.sm },
});
