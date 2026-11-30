import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { setF2FSession } from "../../call/f2fSession";
import { LanguageList } from "../../components/LanguageList";
import { Button, Card, ErrorText, Screen } from "../../components/ui";
import { api } from "../../lib/api";
import { languageLabel } from "../../lib/languages";
import { useSession } from "../../lib/session";
import { colors, radius, space, type } from "../../theme";

const LAST_KEY = "dubash.f2fLang";

export default function Together() {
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

  return (
    <Screen>
      <Text style={type.display}>Face to face</Text>
      <Text style={type.body}>
        At a clinic counter, a shop, or the landlord’s door: put your phone between you. Each of you taps your side, then talks. Dubash speaks the translation aloud.
      </Text>

      <Card style={styles.pair}>
        <View style={styles.side}>
          <Text style={type.label}>You speak</Text>
          <Text style={styles.lang}>{languageLabel(myLang)}</Text>
        </View>
        <Ionicons name="swap-vertical" size={26} color={colors.saffron} />
        <Pressable style={styles.side} onPress={() => setPicking(true)}>
          <Text style={type.label}>They speak</Text>
          <View style={styles.pickRow}>
            <Text style={styles.lang}>{languageLabel(otherLang)}</Text>
            <Ionicons name="chevron-down" size={18} color={colors.muted} />
          </View>
        </Pressable>
      </Card>

      <View style={{ flex: 1 }} />
      <ErrorText>{error}</ErrorText>
      <Button label="Start conversation" icon="mic" onPress={start} busy={busy} />

      <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)}>
        <View style={styles.sheet}>
          <Text style={[type.title, { marginBottom: space.md }]}>They speak</Text>
          <LanguageList value={otherLang} onChange={(c) => { if (c !== myLang) setOtherLang(c); setPicking(false); }} />
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pair: { alignItems: "center", gap: space.md, paddingVertical: space.xl },
  side: { alignItems: "center", gap: 6 },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 6, borderBottomWidth: 2, borderColor: colors.saffron, paddingBottom: 2 },
  lang: { fontSize: 22, fontWeight: "700", color: colors.fg },
  sheet: { flex: 1, padding: space.xl, paddingTop: 48, backgroundColor: colors.bg, borderRadius: radius.lg },
});
