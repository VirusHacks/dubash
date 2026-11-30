import { getAuth, signInWithPhoneNumber, type ConfirmationResult } from "@react-native-firebase/auth";
import { router } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, ErrorText, Screen } from "../components/ui";
import { googleConfigured, signInWithGoogle } from "../lib/googleAuth";
import { normalizePhone } from "../lib/phone";
import { colors, radius, space, type } from "../theme";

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
      <View style={styles.hero}>
        <Image source={require("../../assets/icon.png")} style={styles.logo} />
        <Text style={styles.brand}>Dubash</Text>
        <Text style={styles.tagline}>Your voice. Their language.</Text>
        <Text style={[type.body, styles.center]}>
          Call anyone in India. You speak your language, they hear theirs, live, in a natural voice.
        </Text>
      </View>

      {!testerMode ? (
        <View style={styles.actions}>
          <Button label="Continue with Google" icon="logo-google" onPress={google} busy={busy} />
          <Text style={[type.small, styles.center]}>
            Free. We never read your Google data beyond your name.
          </Text>
          <Pressable onPress={() => setTesterMode(true)}>
            <Text style={styles.link}>Tester? Sign in with a code</Text>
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
          <Text style={styles.link}>Back to Google sign-in</Text>
        </Pressable>
      )}
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: "space-between" },
  hero: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md },
  logo: { width: 96, height: 96, borderRadius: 24, marginBottom: space.sm },
  brand: { fontSize: 40, fontWeight: "800", letterSpacing: -1, color: colors.fg },
  tagline: { fontSize: 18, fontWeight: "600", color: colors.saffron },
  center: { textAlign: "center" },
  actions: { gap: space.md },
  link: { textAlign: "center", color: colors.teal, fontWeight: "600", padding: space.sm },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 14, fontSize: 18, backgroundColor: colors.card },
});
