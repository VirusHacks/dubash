import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Greeting } from "../../components/Greeting";
import { Avatar, Button, Group, Row, T } from "../../components/ui";
import { INDIAN_LANGUAGES, languageLabel } from "../../lib/languages";
import { useSession } from "../../lib/session";
import { colors, fonts, radius, space } from "../../theme";

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "";

const STEPS = [
  { title: "Choose your language", body: "Any of India’s 22 languages, or English." },
  { title: "Call someone", body: "Voice or video. Their phone rings like a normal call." },
  { title: "Talk the way you always do", body: "Each of you hears the other in your own language, with captions." },
];

const MADE_FOR = [
  { icon: "home-outline", title: "Your landlord", body: "Rent, deposit, repairs, move-in date" },
  { icon: "medkit-outline", title: "A clinic or doctor", body: "Symptoms, medicines, follow-ups" },
  { icon: "briefcase-outline", title: "Work", body: "Wages, hours, joining date" },
  { icon: "storefront-outline", title: "Buyers and suppliers", body: "Prices, quantities, delivery" },
  { icon: "heart-outline", title: "Family far away", body: "Relatives who speak another language" },
] as const;

export default function Home() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const mine = languageLabel(profile?.lang).split(" · ")[0];
  const languages = INDIAN_LANGUAGES.filter((l) => l.code !== "en");

  return (
    <View style={{ flex: 1, backgroundColor: colors.grouped }}>
      <View style={{ height: insets.top, backgroundColor: colors.bg }} />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.topBar}>
            <T style={styles.wordmark}>Dubash</T>
            <Pressable accessibilityLabel="Your profile" onPress={() => router.push("/profile")}>
              <Avatar name={profile?.name ?? "?"} size={38} />
            </Pressable>
          </View>
          <Greeting />
          <T v="title" style={styles.lede}>
            Call anyone in India. You speak {mine}, they hear you in their own language.
          </T>
          <View style={styles.ctaRow}>
            <Button kind="call" icon="call" label="Voice call" onPress={() => router.push("/calls")} style={{ flex: 1 }} />
            <Button kind="light" icon="videocam" label="Video call" onPress={() => router.push("/calls")} style={{ flex: 1 }} />
          </View>
          <Pressable style={styles.myLang} onPress={() => router.push("/profile")}>
            <Ionicons name="ear-outline" size={16} color={colors.indigo} />
            <T v="label" style={{ color: colors.fg }}>You hear everyone in {languageLabel(profile?.lang)}</T>
          </Pressable>
        </View>

        <View style={styles.body}>
          <Group>
            <Row
              icon="people"
              iconColor="#fff"
              iconBg={colors.indigo}
              title="Talking in person?"
              subtitle="Interpreter: put your phone between you and talk."
              onPress={() => router.push("/interpreter")}
              last
            />
          </Group>

          <View style={{ gap: space.sm }}>
            <T v="section" style={styles.pad}>{languages.length} Indian languages</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.langStrip}>
              {languages.map((l) => (
                <View key={l.code} style={styles.langChip}>
                  <T style={styles.langNative} numberOfLines={1}>{l.nativeName}</T>
                  <T v="small">{l.name}</T>
                </View>
              ))}
            </ScrollView>
          </View>

          <Group title="How it works">
            {STEPS.map((s, i) => (
              <Row
                key={s.title}
                left={
                  <View style={styles.stepNum}>
                    <T style={styles.stepNumText}>{i + 1}</T>
                  </View>
                }
                title={s.title}
                subtitle={s.body}
                last={i === STEPS.length - 1}
              />
            ))}
          </Group>

          <Group title="Made for calls that matter">
            {MADE_FOR.map((m, i) => (
              <Row key={m.title} icon={m.icon} title={m.title} subtitle={m.body} last={i === MADE_FOR.length - 1} />
            ))}
          </Group>

          <Group footer="Calls aren’t recorded. Contacts are matched on your phone using one-way codes, never uploaded.">
            <Row
              icon="paper-plane-outline"
              iconColor={colors.green}
              iconBg={colors.greenSoft}
              title="Invite someone"
              subtitle="They join from a link, nothing to install."
              onPress={() => Share.share({ message: `Let’s talk, you in your language and me in mine. Join me on Dubash: ${WEB_URL}` })}
              last
            />
          </Group>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.bg, paddingHorizontal: space.xl, paddingBottom: space.xl, gap: space.md, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: space.sm },
  wordmark: { fontFamily: fonts.heavy, fontSize: 22, lineHeight: 30, color: colors.indigo },
  lede: { fontFamily: fonts.semibold, fontSize: 21, lineHeight: 29 },
  ctaRow: { flexDirection: "row", gap: space.md, marginTop: space.xs },
  myLang: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  body: { paddingHorizontal: space.lg, paddingTop: space.xl, gap: space.xl },
  pad: { paddingHorizontal: space.xs },
  langStrip: { gap: space.sm, paddingHorizontal: space.xs },
  langChip: { backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: space.sm, paddingHorizontal: space.md, minWidth: 92 },
  langNative: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 34, color: colors.fg },
  stepNum: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.indigoSoft, alignItems: "center", justifyContent: "center" },
  stepNumText: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.indigo },
});
