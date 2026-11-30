import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { Icon } from "../components/Icon";
import { LanguageList } from "../components/LanguageList";
import { Avatar, Button, Field, IconButton, InlineMessage, Screen, ScreenHeader, T, TextLink } from "../components/ui";
import { api } from "../lib/api";
import { getLanguage } from "../lib/languages";
import { normalizePhone } from "../lib/phone";
import { useSession } from "../lib/session";
import { colors, radius, space } from "../theme";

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
  const chosen = getLanguage(lang);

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
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen style={{ gap: space[5] }}>
        {editing && (
          <IconButton
            icon="chevronLeft"
            label="Back"
            kind="surface"
            size={40}
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))}
            style={{ marginBottom: -space[2] }}
          />
        )}
        <ScreenHeader
          eyebrow={editing ? undefined : "Step 1 of 2"}
          title={editing ? "Your profile" : "About you"}
          subtitle={editing ? undefined : "So people know who’s calling, and Dubash knows which language to speak to you in."}
          right={editing ? <Avatar name={name || "?"} size={52} /> : undefined}
        />

        <View style={{ gap: space[4] }}>
          <Field label="Name" icon="user" placeholder="Your name" value={name} onChangeText={setName} maxLength={60} autoComplete="name" />
          {verifiedPhone ? (
            <View style={styles.verified}>
              <Icon name="smartphone" size={18} color={colors.muted} />
              <T v="bodyStrong" style={{ flex: 1 }}>{verifiedPhone}</T>
              <View style={styles.verifiedTag}>
                <Icon name="checkCircle" size={14} color={colors.accent} />
                <T v="caption" style={{ color: colors.accent }}>Verified</T>
              </View>
            </View>
          ) : (
            <Field
              label="Mobile number"
              icon="smartphone"
              placeholder="Your mobile number"
              keyboardType="phone-pad"
              autoComplete="tel"
              value={phone}
              onChangeText={setPhone}
              hint="So your contacts can find and call you on Dubash."
            />
          )}
        </View>

        <View style={{ flex: 1, gap: space[3] }}>
          <View style={styles.langHead}>
            <T v="label">I speak and want to hear</T>
            {chosen && <T v="secondary" style={{ color: colors.accent }} numberOfLines={1}>{chosen.name}</T>}
          </View>
          <LanguageList value={lang} onChange={setLang} />
        </View>

        <InlineMessage tone="danger">{error}</InlineMessage>
        <View style={{ gap: space[1] }}>
          <Button label={editing ? "Save" : "Continue"} icon={editing ? "check" : "arrowRight"} onPress={save} busy={busy} disabled={!name.trim() || !phoneOk} />
          {editing && <TextLink label="Sign out" tone="danger" onPress={async () => { await s.signOutUser(); router.replace("/"); }} />}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  verified: { flexDirection: "row", alignItems: "center", gap: space[3], backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, paddingHorizontal: space[4], minHeight: 52 },
  verifiedTag: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.accentSoft, borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: space[2] },
  langHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: space[1] },
});
