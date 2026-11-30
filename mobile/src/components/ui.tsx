import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { avatarColor, colors, fonts, radius, space, type } from "../theme";

export { colors };

export type IconName = ComponentProps<typeof Ionicons>["name"];

type Variant = keyof typeof type;

/** All text goes through T so the Mukta type scale is applied everywhere. */
export function T({ v = "body", style, ...rest }: TextProps & { v?: Variant; style?: TextStyle | TextStyle[] }) {
  return <Text {...rest} style={[type[v], style as TextStyle]} />;
}

export function Screen({ children, style, grouped }: { children: ReactNode; style?: ViewStyle; grouped?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: grouped ? colors.grouped : colors.bg, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <T v="largeTitle">{children}</T>;
}

export function Body({ children }: { children: ReactNode }) {
  return <T v="body">{children}</T>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <T v="small" style={{ color: colors.danger }}>{children}</T> : null;
}

type ButtonKind = "primary" | "call" | "secondary" | "light" | "danger";

export function Button({
  label,
  onPress,
  busy,
  disabled,
  kind = "primary",
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  kind?: ButtonKind;
  icon?: IconName;
  style?: ViewStyle;
}) {
  const off = disabled || busy;
  const bg = { primary: colors.fg, call: colors.green, danger: colors.danger, secondary: "transparent", light: colors.grouped }[kind];
  const fg = kind === "secondary" || kind === "light" ? colors.fg : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg },
        kind === "secondary" && styles.secondary,
        (pressed || off) && { opacity: 0.55 },
        style,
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
      <Text style={{ color: "#fff", fontFamily: fonts.bold, fontSize: size * 0.4, lineHeight: size * 0.52 }}>{initials}</Text>
    </View>
  );
}

/** iOS-style grouped section: optional heading, then rows on a white rounded surface. */
export function Group({ title, children, footer, style }: { title?: string; children: ReactNode; footer?: string; style?: ViewStyle }) {
  return (
    <View style={[{ gap: space.sm }, style]}>
      {title && <T v="section" style={{ paddingHorizontal: space.xs }}>{title}</T>}
      <View style={styles.group}>{children}</View>
      {footer && <T v="small" style={{ paddingHorizontal: space.xs }}>{footer}</T>}
    </View>
  );
}

export function Row({
  icon,
  iconColor = colors.indigo,
  iconBg = colors.indigoSoft,
  left,
  title,
  subtitle,
  right,
  onPress,
  last,
}: {
  icon?: IconName;
  iconColor?: string;
  iconBg?: string;
  left?: ReactNode;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const body = (
    <View style={styles.row}>
      {left ??
        (icon && (
          <View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
            <Ionicons name={icon} size={19} color={iconColor} />
          </View>
        ))}
      <View style={[styles.rowText, !last && styles.rowDivider]}>
        <View style={{ flex: 1 }}>
          <T v="heading" numberOfLines={1}>{title}</T>
          {subtitle && <T v="small" numberOfLines={2}>{subtitle}</T>}
        </View>
        {right ?? (onPress && <Ionicons name="chevron-forward" size={18} color={colors.faint} />)}
      </View>
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { backgroundColor: colors.grouped }}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.group, { padding: space.lg }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space.xl, gap: space.lg },
  button: { paddingVertical: 14, paddingHorizontal: 18, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  secondary: { borderWidth: 1, borderColor: colors.line },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  buttonText: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22 },
  group: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: space.lg, gap: space.md, minHeight: 60 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 10, paddingRight: space.lg },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
});
