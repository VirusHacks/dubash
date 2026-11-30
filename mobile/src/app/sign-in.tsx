import { getAuth, signInWithPhoneNumber, type ConfirmationResult } from "@react-native-firebase/auth";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { Body, Button, colors, ErrorText, Screen, Title } from "../components/ui";
import { normalizePhone } from "../lib/phone";

export default function SignIn() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    const e164 = normalizePhone(phone);
    if (!e164) return setError("That doesn't look like a valid phone number.");
    setBusy(true);
    setError(null);
    try {
      setConfirm(await signInWithPhoneNumber(getAuth(), e164));
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!confirm) return;
    setBusy(true);
    setError(null);
    try {
      await confirm.confirm(code.trim());
      router.replace("/");
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>Dubash</Title>
      <Body>Your voice. Their language. Sign in with your phone number.</Body>
      {!confirm ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="98400 12345"
            keyboardType="phone-pad"
            autoComplete="tel"
            value={phone}
            onChangeText={setPhone}
          />
          <Button label="Send code" onPress={sendCode} busy={busy} disabled={!phone.trim()} />
        </>
      ) : (
        <>
          <Body>Enter the 6-digit code for {normalizePhone(phone)}.</Body>
          <TextInput
            style={styles.input}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="sms-otp"
            maxLength={6}
            value={code}
            onChangeText={setCode}
          />
          <Button label="Verify" onPress={verify} busy={busy} disabled={code.trim().length < 6} />
          <Button label="Use a different number" kind="secondary" onPress={() => setConfirm(null)} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

function friendly(e: unknown): string {
  const code = (e as { code?: string }).code ?? "";
  if (code.includes("invalid-verification-code")) return "That code isn't right.";
  if (code.includes("billing") || code.includes("quota") || code.includes("too-many-requests"))
    return "Real SMS isn't available on the free plan — use a number added under Firebase test phone numbers.";
  return (e as Error).message ?? "Something went wrong.";
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 14,
    fontSize: 20,
    letterSpacing: 1,
    backgroundColor: "#fff",
  },
});
