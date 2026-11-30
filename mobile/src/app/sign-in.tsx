import { getAuth, signInWithPhoneNumber, type ConfirmationResult } from "@react-native-firebase/auth";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { Greeting } from "../components/Greeting";
import { Icon } from "../components/Icon";
import { Button, Field, InlineMessage, T, TextLink, Wordmark } from "../components/ui";
import { Waveform } from "../components/Waveform";
import { googleConfigured, signInWithGoogle } from "../lib/googleAuth";
import { normalizePhone } from "../lib/phone";
import { colors, fonts, gutter, radius, space } from "../theme";

export default function SignIn() {
  const insets = useSafeAreaInsets();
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
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        {/* Stage */}
        <View style={[styles.stage, { paddingTop: insets.top + space[4] }]}>
          <Wordmark dark />
          <View style={styles.wave}>
            <Waveform />
          </View>
          <View style={styles.hero}>
            <Greeting dark size={60} />
            <T style={styles.headline} accessibilityRole="header">Your voice.{"\n"}Their language.</T>
            <T v="body" style={styles.lede}>
              Call anyone in India. You speak your language, they hear theirs, live, with captions.
            </T>
          </View>
          <View style={styles.pills}>
            <Feature icon="languages" label="22 Indian languages" />
            <Feature icon="captions" label="Live captions" />
          </View>
        </View>

        {/* Actions */}
        <View style={[styles.panel, { paddingBottom: insets.bottom + space[5] }]}>
          {!testerMode ? (
            <View style={styles.actions}>
              <T v="title3">Get started</T>
              <Button
                label="Continue with Google"
                kind="primary"
                onPress={google}
                busy={busy}
                leading={<GoogleMark />}
                style={{ marginTop: space[2] }}
              />
              <TextLink label="Testers: sign in with a code" onPress={() => setTesterMode(true)} />
              <InlineMessage tone="danger">{error}</InlineMessage>
            </View>
          ) : (
            <TesterSignIn onBack={googleConfigured ? () => setTesterMode(false) : undefined} />
          )}
          <View style={styles.privacy}>
            <Icon name="shield" size={14} color={colors.faint} />
            <T v="caption" style={{ flex: 1, color: colors.faint }}>Calls aren’t recorded. Contacts are matched on your phone.</T>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Feature({ icon, label }: { icon: "languages" | "captions"; label: string }) {
  return (
    <View style={styles.feature}>
      <Icon name={icon} size={15} color={colors.live} />
      <T v="caption" style={{ color: colors.onDark }}>{label}</T>
    </View>
  );
}

/** Google's "G" mark, in Google's brand colours as their sign-in guidelines require. */
function GoogleMark() {
  return (
    <View style={styles.gBadge}>
      <Svg width={16} height={16} viewBox="0 0 48 48">
        <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </Svg>
    </View>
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
      <View style={{ gap: space[1] }}>
        <T v="label" style={{ color: colors.accent }}>Tester sign-in</T>
        <T v="title3">{confirm ? "Enter your code" : "Sign in with a test number"}</T>
      </View>
      {!confirm ? (
        <>
          <Field
            label="Phone number"
            icon="smartphone"
            placeholder="Tester phone number"
            keyboardType="phone-pad"
            autoComplete="tel"
            value={phone}
            onChangeText={setPhone}
            hint="Use a number set up as a Firebase test number."
          />
          <Button
            label="Send code"
            icon="arrowRight"
            disabled={!normalizePhone(phone)}
            busy={busy}
            onPress={() => run(async () => setConfirm(await signInWithPhoneNumber(getAuth(), normalizePhone(phone)!)))}
          />
        </>
      ) : (
        <>
          <Field
            label={`Code sent to ${normalizePhone(phone) ?? phone}`}
            icon="lock"
            placeholder="6-digit code"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChangeText={setCode}
          />
          <Button
            label="Verify"
            disabled={code.length < 6}
            busy={busy}
            onPress={() => run(async () => { await confirm.confirm(code); router.replace("/"); })}
          />
          <TextLink label="Use a different number" tone="muted" onPress={() => { setConfirm(null); setCode(""); setError(null); }} />
        </>
      )}
      <InlineMessage tone="danger">{error}</InlineMessage>
      {onBack && <TextLink label="Back to Google sign-in" onPress={onBack} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.forest },
  stage: { flex: 1, minHeight: 420, paddingHorizontal: gutter, paddingBottom: space[8], backgroundColor: colors.forest, gap: space[6] },
  wave: { flex: 1, justifyContent: "center", minHeight: 96 },
  hero: { justifyContent: "flex-end", gap: space[3] },
  headline: { fontFamily: fonts.heavy, fontSize: 40, lineHeight: 44, letterSpacing: -1.6, color: colors.onDark, marginTop: space[2] },
  lede: { color: colors.onDarkMuted, maxWidth: 340 },
  pills: { flexDirection: "row", gap: space[2], flexWrap: "wrap" },
  feature: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: 1, borderColor: colors.glassBorder },
  panel: { backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: gutter, paddingTop: space[6], gap: space[5], marginTop: -space[6] },
  actions: { gap: space[3] },
  gBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  privacy: { flexDirection: "row", alignItems: "center", gap: space[2], justifyContent: "center" },
});
