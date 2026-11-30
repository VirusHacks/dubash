import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { avatarColor, colors, radius, space, type } from "../theme";

export { colors };

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Screen({ children, style, scroll }: { children: ReactNode; style?: ViewStyle; scroll?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.lg, paddingBottom: scroll ? 0 : insets.bottom + space.lg }, style]}>
      {children}
    </View>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={type.display}>{children}</Text>;
}

export function Body({ children }: { children: ReactNode }) {
  return <Text style={type.body}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <Text style={styles.error}>{children}</Text> : null;
}

export function Button({
  label,
  onPress,
  busy,
  disabled,
  kind = "primary",
  icon,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  kind?: "primary" | "secondary" | "light";
  icon?: IconName;
}) {
  const off = disabled || busy;
  const fg = kind === "primary" ? colors.onInk : colors.fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        kind === "secondary" && styles.secondary,
        kind === "light" && styles.light,
        (pressed || off) && { opacity: 0.6 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonRow}>
          {icon && <Ionicons name={icon} size={20} color={fg} />}
          <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(name), alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontSize: size * 0.4, fontWeight: "700" }}>{initials}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.xl, gap: space.lg },
  error: { fontSize: 14, color: colors.danger },
  button: { backgroundColor: colors.ink, paddingVertical: 15, paddingHorizontal: 18, borderRadius: radius.md, alignItems: "center" },
  secondary: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.line },
  light: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  buttonText: { fontSize: 16, fontWeight: "600" },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.line },
});
