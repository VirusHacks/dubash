import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { setF2FSession } from "../../call/f2fSession";
import { LanguageList } from "../../components/LanguageList";
import { Button, ErrorText, Group, Row, Screen, T } from "../../components/ui";
import { api } from "../../lib/api";
import { getLanguage } from "../../lib/languages";
import { useSession } from "../../lib/session";
import { colors, fonts, radius, space } from "../../theme";

const LAST_KEY = "dubash.f2fLang";

export default function Interpreter() {
  const { profile } = useSession();
  const myLang = profile?.lang ?? "en";
  const [otherLang, setOtherLang] = useState(myLang === "ta" ? "hi" : "ta");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(LAST_KEY).then((v) => {
      if (v && v !== myLang) setOtherLang(v);
    });
  }, [myLang]);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const s = await api.f2f(otherLang);
      setF2FSession({ ...s, myLang, otherLang });
      AsyncStorage.setItem(LAST_KEY, otherLang).catch(() => {});
      router.push("/f2f");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const them = getLanguage(otherLang);
  const me = getLanguage(myLang);

  return (
    <Screen grouped>
      <T v="largeTitle">Interpreter</T>
      <T v="body">
        For conversations in person: at a clinic counter, a shop, or the landlord’s door. Put your phone between you. Each of you taps your side, then speaks, and Dubash says it aloud in the other language.
      </T>

      {/* A small picture of the screen: their half upside down on top, yours below. */}
      <View style={styles.preview}>
        <Pressable style={[styles.half, styles.top]} onPress={() => setPicking(true)}>
          <View style={styles.flip}>
            <T style={styles.halfNative}>{them?.nativeName ?? otherLang}</T>
            <View style={styles.change}>
              <T v="label" style={{ color: "#fff" }}>They speak {them?.name}</T>
              <Ionicons name="chevron-down" size={14} color="#fff" />
            </View>
          </View>
        </Pressable>
        <View style={[styles.half, styles.bottom]}>
          <T style={[styles.halfNative, { color: colors.fg }]}>{me?.nativeName ?? myLang}</T>
          <T v="label">You speak {me?.name}</T>
        </View>
      </View>

      <Group>
        <Row icon="hand-left-outline" title="Tap your half before you speak" subtitle="The mic follows whoever tapped last." />
        <Row icon="volume-high-outline" title="Translations are spoken aloud" subtitle="With captions on each half, so both of you can read along." last />
      </Group>

      <View style={{ flex: 1 }} />
      <ErrorText>{error}</ErrorText>
      <Button label="Start interpreter" icon="mic" kind="primary" onPress={start} busy={busy} />

      <Modal visible={picking} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicking(false)}>
        <View style={styles.sheet}>
          <T v="title" style={{ marginBottom: space.md }}>They speak</T>
          <LanguageList value={otherLang} onChange={(c) => { if (c !== myLang) setOtherLang(c); setPicking(false); }} />
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { borderRadius: radius.xl, overflow: "hidden", height: 220 },
  half: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  top: { backgroundColor: colors.indigo },
  bottom: { backgroundColor: colors.card },
  flip: { transform: [{ rotate: "180deg" }], alignItems: "center", gap: 2 },
  halfNative: { fontFamily: fonts.heavy, fontSize: 34, lineHeight: 46, color: "#fff" },
  change: { flexDirection: "row", alignItems: "center", gap: 4 },
  sheet: { flex: 1, padding: space.xl, paddingTop: space.xl, backgroundColor: colors.grouped },
});
