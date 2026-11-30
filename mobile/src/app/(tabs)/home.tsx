import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, Button, Card, type IconName } from "../../components/ui";
import { languageLabel } from "../../lib/languages";
import { useSession } from "../../lib/session";
import { colors, radius, space, type } from "../../theme";

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "";

const STEPS: { icon: IconName; title: string; body: string }[] = [
  { icon: "language-outline", title: "Pick your language", body: "Speak and listen in any of India's 22 languages, or English." },
  { icon: "call-outline", title: "Call a contact", body: "Voice or video. Their phone rings like a normal call." },
  { icon: "chatbubbles-outline", title: "Just talk", body: "Dubash dubs both sides live, with captions, so nobody has to switch languages." },
];

const USES: { icon: IconName; label: string }[] = [
  { icon: "home-outline", label: "Rent & landlord" },
  { icon: "medkit-outline", label: "Clinic visits" },
  { icon: "briefcase-outline", label: "Work & wages" },
  { icon: "storefront-outline", label: "Buyers & suppliers" },
  { icon: "people-outline", label: "Family" },
];

export default function Home() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const firstName = profile?.name.split(" ")[0] ?? "";

  function invite() {
    Share.share({
      message: `Let's talk — you in your language, me in mine. Join me on Dubash: ${WEB_URL}`,
    });
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg }]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={type.small}>Namaste</Text>
          <Text style={type.display}>{firstName}</Text>
        </View>
        <Pressable accessibilityLabel="Your profile" onPress={() => router.push("/profile")}>
          <Avatar name={profile?.name ?? "?"} size={48} />
        </Pressable>
      </View>

      <Pressable style={styles.langChip} onPress={() => router.push("/profile")}>
        <Ionicons name="ear-outline" size={18} color={colors.teal} />
        <Text style={styles.langChipText}>You speak & hear {languageLabel(profile?.lang)}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.faint} />
      </Pressable>

      <LinearGradient colors={[colors.ink, "#2A1A10"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <Text style={styles.heroKicker}>YOUR VOICE. THEIR LANGUAGE.</Text>
        <Text style={styles.heroTitle}>Talk to anyone, in their language.</Text>
        <Text style={styles.heroBody}>
          You speak {languageLabel(profile?.lang).split(" · ")[0]}. They hear you in Tamil, Telugu, Bengali, whatever they speak, live.
        </Text>
        <View style={styles.heroActions}>
          <Pressable style={[styles.heroBtn, { backgroundColor: colors.accept }]} onPress={() => router.push("/calls")}>
            <Ionicons name="call" size={18} color="#fff" />
            <Text style={styles.heroBtnText}>Voice call</Text>
          </Pressable>
          <Pressable style={[styles.heroBtn, { backgroundColor: colors.glassStrong }]} onPress={() => router.push("/calls")}>
            <Ionicons name="videocam" size={18} color="#fff" />
            <Text style={styles.heroBtnText}>Video call</Text>
          </Pressable>
        </View>
      </LinearGradient>

      <Text style={type.label}>How it works</Text>
      <Card style={{ gap: space.lg }}>
        {STEPS.map((s, i) => (
          <View key={s.title} style={styles.step}>
            <View style={[styles.stepIcon, { backgroundColor: i === 1 ? colors.tealSoft : colors.saffronSoft }]}>
              <Ionicons name={s.icon} size={22} color={i === 1 ? colors.teal : colors.saffron} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.heading}>{s.title}</Text>
              <Text style={type.small}>{s.body}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Text style={type.label}>Made for calls that matter</Text>
      <View style={styles.uses}>
        {USES.map((u) => (
          <View key={u.label} style={styles.use}>
            <Ionicons name={u.icon} size={16} color={colors.fg} />
            <Text style={styles.useText}>{u.label}</Text>
          </View>
        ))}
      </View>

      <Card style={{ gap: space.md }}>
        <Text style={type.heading}>Someone not on Dubash yet?</Text>
        <Text style={type.small}>Send them a link. The call opens in their browser, nothing to install.</Text>
        <Button label="Invite someone" icon="share-social-outline" kind="light" onPress={invite} />
      </Card>

      <View style={styles.privacy}>
        <Ionicons name="lock-closed-outline" size={14} color={colors.faint} />
        <Text style={[type.small, { color: colors.faint, flex: 1 }]}>
          Calls aren’t recorded. Your contacts are hashed on your phone and never uploaded.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl, paddingBottom: space.xxl, gap: space.lg },
  header: { flexDirection: "row", alignItems: "center" },
  langChip: { flexDirection: "row", alignItems: "center", gap: space.sm, alignSelf: "flex-start", backgroundColor: colors.tealSoft, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 14 },
  langChipText: { color: colors.fg, fontWeight: "600" },
  hero: { borderRadius: radius.xl, padding: space.xl, gap: space.md },
  heroKicker: { color: colors.saffron, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  heroTitle: { color: colors.onInk, fontSize: 26, fontWeight: "700", letterSpacing: -0.3 },
  heroBody: { color: colors.onInkMuted, fontSize: 15, lineHeight: 22 },
  heroActions: { flexDirection: "row", gap: space.md, marginTop: space.sm },
  heroBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 12, borderRadius: radius.pill },
  heroBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  step: { flexDirection: "row", gap: space.md, alignItems: "center" },
  stepIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  uses: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  use: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 12 },
  useText: { color: colors.fg, fontSize: 13, fontWeight: "600" },
  privacy: { flexDirection: "row", gap: space.sm, alignItems: "flex-start", marginTop: space.sm },
});
