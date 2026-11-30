import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { setF2FSession } from "../../call/f2fSession";
import { Icon } from "../../components/Icon";
import { LanguageList } from "../../components/LanguageList";
import { Button, Chip, Group, InlineMessage, PressableScale, Row, ScreenHeader, Sheet, T } from "../../components/ui";
import { api } from "../../lib/api";
import { getLanguage } from "../../lib/languages";
import { useSession } from "../../lib/session";
import { colors, fonts, gutter, radius, scriptLineHeight, space } from "../../theme";

const LAST_KEY = "dubash.f2fLang";

export default function Interpreter() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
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
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space[4] }]}>
        <ScreenHeader
          title="Interpreter"
          subtitle="For conversations in person: a clinic counter, a shop, the landlord’s door. Put your phone between you and take turns."
        />

        {/* A picture of the screen: their half upside down on top, yours below. */}
        <View style={styles.preview} accessibilityLabel={`They speak ${them?.name ?? otherLang}, you speak ${me?.name ?? myLang}`}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`They speak ${them?.name ?? otherLang}. Change their language`}
            onPress={() => setPicking(true)}
            scaleTo={0.99}
            style={[styles.half, styles.top]}
          >
            <View style={styles.flip}>
              <Text style={[styles.halfNative, { color: colors.onDark }]} numberOfLines={1} adjustsFontSizeToFit>{them?.nativeName ?? otherLang}</Text>
            </View>
            <View style={styles.change}>
              <Chip tone="glass" label={`They speak ${them?.name ?? otherLang}`} chevron />
            </View>
          </PressableScale>
          <View style={styles.swap}>
            <Icon name="languages" size={18} color={colors.forest} />
          </View>
          <View style={[styles.half, styles.bottom]}>
            <Text style={[styles.halfNative, { color: colors.forest }]} numberOfLines={1} adjustsFontSizeToFit>{me?.nativeName ?? myLang}</Text>
            <T v="caption">You speak {me?.name ?? myLang}</T>
          </View>
        </View>

        <Group>
          <Row icon="hand" title="Tap your half before you speak" subtitle="The microphone follows whoever tapped last." />
          <Row icon="speaker" title="Translations are spoken aloud" subtitle="With captions on each half, so both of you can read along." last />
        </Group>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: space[4] }]}>
        <InlineMessage tone="danger">{error}</InlineMessage>
        <Button label="Start interpreter" icon="mic" onPress={start} busy={busy} />
      </View>

      <Sheet visible={picking} onClose={() => setPicking(false)} title="They speak" subtitle="Dubash speaks to them in this language." full>
        <LanguageList value={otherLang} exclude={myLang} onChange={(c) => { if (c !== myLang) setOtherLang(c); setPicking(false); }} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: gutter, gap: space[5], paddingBottom: space[4] },
  preview: { borderRadius: radius.xl, overflow: "hidden", height: 280, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  half: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2, paddingHorizontal: space[5], paddingTop: space[3] },
  top: { backgroundColor: colors.forest },
  bottom: { backgroundColor: colors.surface },
  flip: { transform: [{ rotate: "180deg" }], alignItems: "center", gap: 2 },
  halfNative: { fontFamily: fonts.heavy, fontSize: 34, lineHeight: scriptLineHeight(34), letterSpacing: -0.8 },
  change: { position: "absolute", left: space[3], top: space[3] },
  swap: { position: "absolute", alignSelf: "center", top: 140 - 20, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.live, alignItems: "center", justifyContent: "center", zIndex: 2, borderWidth: 3, borderColor: colors.surface },
  footer: { paddingHorizontal: gutter, paddingTop: space[3], gap: space[3] },
});
