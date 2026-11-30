import { getAuth, signInWithPhoneNumber, type ConfirmationResult } from "@react-native-firebase/auth";
import { router } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Greeting } from "../components/Greeting";
import { Button, ErrorText, Screen, T } from "../components/ui";
import { googleConfigured, signInWithGoogle } from "../lib/googleAuth";
import { normalizePhone } from "../lib/phone";
import { colors, fonts, radius, space } from "../theme";

export default function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testerMode, setTesterMode] = useState(!googleConfigured);

  async function google() {
    setBusy(true);
    setError(null);
    try {
      if (await signInWithGoogle()) router.replace("/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen style={styles.screen}>
      <View style={styles.brandRow}>
        <Image source={require("../../assets/icon.png")} style={styles.logo} />
        <T style={styles.brand}>Dubash</T>
      </View>
      <View style={styles.hero}>
        <Greeting />
        <T v="title" style={styles.lede}>Call anyone in India. You speak your language, they hear theirs.</T>
        <T v="body">Live, in a natural voice, with captions. Free.</T>
      </View>

      {!testerMode ? (
        <View style={styles.actions}>
          <Button label="Continue with Google" icon="logo-google" onPress={google} busy={busy} />
          <Pressable onPress={() => setTesterMode(true)}>
            <T v="label" style={styles.link}>Testers: sign in with a code</T>
          </Pressable>
        </View>
      ) : (
        <TesterSignIn onBack={googleConfigured ? () => setTesterMode(false) : undefined} />
      )}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

/** Firebase test numbers with fixed codes (free plan has no real SMS). */
function TesterSignIn({ onBack }: { onBack?: () => void }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      const c = (e as { code?: string }).code ?? "";
      setError(c.includes("invalid-verification-code") ? "That code isn't right." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.actions}>
      {!confirm ? (
        <>
          <TextInput style={styles.input} placeholder="Tester phone number" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          <Button
            label="Send code"
            disabled={!normalizePhone(phone)}
            busy={busy}
            onPress={() => run(async () => setConfirm(await signInWithPhoneNumber(getAuth(), normalizePhone(phone)!)))}
          />
        </>
      ) : (
        <>
          <TextInput style={styles.input} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} />
          <Button
            label="Verify"
            disabled={code.length < 6}
            busy={busy}
            onPress={() => run(async () => { await confirm.confirm(code); router.replace("/"); })}
          />
        </>
      )}
      {onBack && (
        <Pressable onPress={onBack}>
          <T v="label" style={styles.link}>Back to Google sign-in</T>
        </Pressable>
      )}
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: "space-between" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  logo: { width: 36, height: 36, borderRadius: 10 },
  brand: { fontFamily: fonts.heavy, fontSize: 22, lineHeight: 30, color: colors.indigo },
  hero: { flex: 1, justifyContent: "center", gap: space.md },
  lede: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 32 },
  actions: { gap: space.md },
  link: { textAlign: "center", color: colors.indigo, padding: space.sm },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 14, fontSize: 18, fontFamily: fonts.regular, backgroundColor: colors.grouped },
});
