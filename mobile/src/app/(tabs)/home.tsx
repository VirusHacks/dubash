import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { startCall } from "../../call/callController";
import { Icon, type IconName } from "../../components/Icon";
import { Avatar, Chip, Group, IconButton, InlineMessage, PressableScale, Row, T, TextLink, Wordmark } from "../../components/ui";
import type { Peer } from "../../lib/api";
import { greetingFor, isMissed, recentSubtitle, when } from "../../lib/callFormat";
import { getLanguage } from "../../lib/languages";
import { useRecents } from "../../lib/recents";
import { useSession } from "../../lib/session";
import { colors, fonts, gutter, radius, scriptLineHeight, space } from "../../theme";

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "";

export default function Home() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const recents = useRecents();
  const [calling, setCalling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const first = profile?.name?.trim().split(/\s+/)[0] ?? "";
  const mine = getLanguage(profile?.lang);
  const recent = recents.slice(0, 4);

  async function callBack(peer: Peer, video: boolean, key: string) {
    if (calling) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setCalling(key);
    setError(null);
    try {
      await startCall(peer, video);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCalling(null);
    }
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space[3] }]}>
        <View style={styles.topBar}>
          <Wordmark />
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.push("/profile")} hitSlop={6}>
            <Avatar name={profile?.name ?? "?"} size={40} />
          </Pressable>
        </View>

        <View style={{ gap: space[1] }}>
          <T v="secondary">{greetingFor()}{first ? "," : ""}</T>
          <T v="title1" accessibilityRole="header">{first || "Welcome"}</T>
        </View>

        {/* Your language */}
        <View style={styles.langCard}>
          <View style={styles.langTop}>
            <T v="label" style={{ color: colors.live }}>You speak and hear</T>
            <Chip tone="glass" label="Change" accessibilityLabel="Change your language" onPress={() => router.push("/profile")} />
          </View>
          <Text style={styles.langNative} numberOfLines={1} adjustsFontSizeToFit>{mine?.nativeName ?? profile?.lang ?? ""}</Text>
          {mine && mine.nativeName !== mine.name && <T v="bodyStrong" style={{ color: colors.onDarkMuted }}>{mine.name}</T>}
          <View style={styles.langFoot}>
            <Icon name="ear" size={16} color={colors.live} />
            <T v="secondary" style={{ color: colors.onDarkMuted, flex: 1 }}>Everyone you call hears you in their own language.</T>
          </View>
        </View>

        {/* Quick actions */}
        <View style={styles.quick}>
          <QuickAction icon="phone" title="Voice call" body="Pick a contact" onPress={() => router.push({ pathname: "/calls", params: { new: "voice" } })} />
          <QuickAction icon="video" title="Video call" body="See each other" onPress={() => router.push({ pathname: "/calls", params: { new: "video" } })} />
        </View>

        <Group>
          <Row
            icon="interpreter"
            tone="forest"
            title="Talking in person?"
            subtitle="Interpreter: put your phone between you and talk."
            onPress={() => router.push("/interpreter")}
            last
          />
        </Group>

        <InlineMessage tone="danger">{error}</InlineMessage>

        <Group title="Recent" action={recent.length > 0 ? <TextLink label="See all" onPress={() => router.push("/calls")} /> : undefined}>
          {recent.length === 0 ? (
            <View style={styles.noRecents}>
              <View style={styles.noRecentsIcon}>
                <Icon name="phone" size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T v="bodyStrong">No calls yet</T>
                <T v="secondary">Your calls appear here, with the language each person speaks.</T>
              </View>
            </View>
          ) : (
            recent.map((r, i) => {
              const key = `h-${r.id}`;
              const peerLang = getLanguage(r.peer.lang);
              return (
                <Row
                  key={r.id}
                  left={<Avatar name={r.peer.name} size={44} />}
                  title={r.peer.name}
                  subtitle={isMissed(r) ? `Missed call · ${when(r.at)}` : `${peerLang ? `Speaks ${peerLang.name}` : recentSubtitle(r)} · ${when(r.at)}`}
                  subtitleTone={isMissed(r) ? "danger" : undefined}
                  right={
                    calling === key ? (
                      <ActivityIndicator color={colors.accent} />
                    ) : (
                      <View style={styles.recentRight}>
                        <IconButton
                          icon={r.video ? "video" : "phone"}
                          label={`Call ${r.peer.name} back`}
                          size={40}
                          iconSize={18}
                          onPress={() => callBack(r.peer, r.video, key)}
                        />
                      </View>
                    )
                  }
                  last={i === recent.length - 1}
                />
              );
            })
          )}
        </Group>

        <Group footer="Calls aren’t recorded. Contacts are matched on your phone using one-way codes, never uploaded.">
          <Row
            icon="send"
            title="Invite someone"
            subtitle="They join from a link, nothing to install."
            onPress={() => Share.share({ message: `Let’s talk, you in your language and me in mine. Join me on Dubash: ${WEB_URL}` })}
            last
          />
        </Group>
      </ScrollView>
    </View>
  );
}

function QuickAction({ icon, title, body, onPress }: { icon: IconName; title: string; body: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`New ${title.toLowerCase()}`} onPress={onPress} style={styles.quickTile}>
      <View style={styles.quickIcon}>
        <Icon name={icon} size={20} color={colors.white} />
      </View>
      <View style={{ gap: 2 }}>
        <T v="bodyStrong">{title}</T>
        <T v="caption">{body}</T>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: gutter, paddingBottom: space[10], gap: space[5] },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  langCard: { backgroundColor: colors.forest, borderRadius: radius.xl, padding: space[5], gap: space[1], overflow: "hidden" },
  langTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space[2] },
  langNative: { fontFamily: fonts.heavy, fontSize: 44, lineHeight: scriptLineHeight(44), letterSpacing: -1.2, color: colors.onDark },
  langFoot: { flexDirection: "row", alignItems: "center", gap: space[2], marginTop: space[4], paddingTop: space[4], borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine },
  quick: { flexDirection: "row", gap: space[3] },
  quickTile: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space[4], gap: space[4], borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  quickIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  recentRight: { flexDirection: "row", alignItems: "center", gap: space[3] },
  noRecents: { flexDirection: "row", alignItems: "center", gap: space[3], padding: space[4] },
  noRecentsIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
});
