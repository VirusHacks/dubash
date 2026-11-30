/**
 * Dubash UI primitives for React Native. Same component language as the web app
 * (frontend/web/src/app/globals.css): forest primary buttons, emerald for call
 * actions, ivory grounds, white grouped surfaces, Lucide icons, Manrope type.
 */
import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, gutter, motion, radius, size, space, type } from "../theme";
import { Icon, type IconName } from "./Icon";

export { colors };
export type { IconName };

type Variant = keyof typeof type;

/** All text goes through T so the Manrope scale is applied everywhere. */
export function T({ v = "body", style, ...rest }: TextProps & { v?: Variant; style?: StyleProp<TextStyle> }) {
  return <Text {...rest} style={[type[v], style]} />;
}

// --- press feedback -------------------------------------------------------------

/** Layout props that belong on the outer Pressable so flex rows and absolute positioning work. */
const OUTER_KEYS = ["flex", "flexGrow", "flexShrink", "flexBasis", "alignSelf", "width", "minWidth", "maxWidth", "margin", "marginTop", "marginBottom", "marginLeft", "marginRight", "marginHorizontal", "marginVertical", "position", "top", "left", "right", "bottom", "zIndex"] as const;

/** Pressable with the shared press response: a quick scale-down and back. */
export function PressableScale({
  children,
  style,
  scaleTo = motion.pressScale,
  disabled,
  ...rest
}: Omit<PressableProps, "style" | "children"> & { children: ReactNode; style?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 6 : 0 }).start();
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) ((OUTER_KEYS as readonly string[]).includes(k) ? outer : inner)[k] = v;
  if (outer.flex !== undefined || outer.flexGrow !== undefined) inner.flexGrow = 1;
  return (
    <Pressable {...rest} disabled={disabled} style={outer as ViewStyle} onPressIn={(e) => { to(scaleTo); rest.onPressIn?.(e); }} onPressOut={(e) => { to(1); rest.onPressOut?.(e); }}>
      <Animated.View style={[inner as ViewStyle, { transform: [{ scale }] }, disabled && { opacity: 0.45 }]}>{children}</Animated.View>
    </Pressable>
  );
}

// --- layout ---------------------------------------------------------------------

export function Screen({
  children,
  style,
  dark,
  edges = ["top", "bottom"],
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  dark?: boolean;
  edges?: ("top" | "bottom")[];
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: dark ? colors.pine : colors.bg,
          paddingTop: edges.includes("top") ? insets.top + space[4] : 0,
          paddingBottom: edges.includes("bottom") ? insets.bottom + space[4] : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Large page title with an optional eyebrow, supporting line and trailing accessory. */
export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  right,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1, gap: space[1] }}>
        {eyebrow && <T v="label" style={{ color: colors.accent }}>{eyebrow}</T>}
        <T v="title1" accessibilityRole="header">{title}</T>
        {subtitle && <T v="body" style={{ marginTop: space[1] }}>{subtitle}</T>}
      </View>
      {right}
    </View>
  );
}

export function Wordmark({ dark }: { dark?: boolean }) {
  return (
    <View style={styles.wordmark} accessibilityRole="header" accessibilityLabel="Dubash">
      <View style={[styles.wordmarkGlyph, dark && { backgroundColor: colors.live }]}>
        <Icon name="audio" size={14} color={dark ? colors.forest : colors.live} strokeWidth={2.25} />
      </View>
      <Text style={[styles.wordmarkText, dark && { color: colors.onDark }]}>dubash</Text>
    </View>
  );
}

// --- buttons --------------------------------------------------------------------

type ButtonKind = "primary" | "accent" | "secondary" | "outline" | "ghost" | "danger" | "onDark" | "glass";

const BUTTON: Record<ButtonKind, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.forest, fg: colors.onDark },
  accent: { bg: colors.accent, fg: colors.white },
  secondary: { bg: colors.surfaceMuted, fg: colors.fg },
  outline: { bg: "transparent", fg: colors.fg, border: colors.line },
  ghost: { bg: "transparent", fg: colors.accent },
  danger: { bg: colors.danger, fg: colors.white },
  onDark: { bg: colors.onDark, fg: colors.forest },
  glass: { bg: colors.glassLight, fg: colors.onDark, border: colors.glassBorder },
};

export function Button({
  label,
  onPress,
  busy,
  disabled,
  kind = "primary",
  icon,
  leading,
  small,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  kind?: ButtonKind;
  icon?: IconName;
  /** Custom leading mark (e.g. a third-party logo) instead of an icon. */
  leading?: ReactNode;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const k = BUTTON[kind];
  const off = disabled || busy;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      onPress={onPress}
      disabled={off}
      style={[
        styles.button,
        { backgroundColor: k.bg, height: small ? size.buttonSmall : size.button, paddingHorizontal: small ? space[4] : space[5] },
        k.border ? { borderWidth: 1, borderColor: k.border } : null,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={k.fg} />
      ) : (
        <View style={styles.buttonRow}>
          {leading}
          {icon && <Icon name={icon} size={small ? 16 : 20} color={k.fg} />}
          <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: k.fg }]} numberOfLines={1}>{label}</Text>
        </View>
      )}
    </PressableScale>
  );
}

type IconButtonKind = "soft" | "plain" | "surface" | "accent" | "glass" | "glassActive" | "danger";

const ICON_BUTTON: Record<IconButtonKind, { bg: string; fg: string; border?: string }> = {
  soft: { bg: colors.accentSoft, fg: colors.accent },
  plain: { bg: "transparent", fg: colors.fg },
  surface: { bg: colors.surface, fg: colors.fg, border: colors.line },
  accent: { bg: colors.accent, fg: colors.white },
  glass: { bg: colors.glassLight, fg: colors.onDark },
  glassActive: { bg: colors.glassActive, fg: colors.forest },
  danger: { bg: colors.danger, fg: colors.white },
};

export function IconButton({
  icon,
  label,
  onPress,
  kind = "soft",
  size: d = size.touch,
  iconSize,
  disabled,
  style,
}: {
  icon: IconName;
  /** Required: icon-only buttons need a spoken name. */
  label: string;
  onPress: () => void;
  kind?: IconButtonKind;
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const k = ICON_BUTTON[kind];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={d < size.touch ? (size.touch - d) / 2 : 0}
      scaleTo={0.92}
      style={[
        { width: d, height: d, borderRadius: d / 2, backgroundColor: k.bg, alignItems: "center", justifyContent: "center" },
        k.border ? { borderWidth: 1, borderColor: k.border } : null,
        style,
      ]}
    >
      <Icon name={icon} size={iconSize ?? Math.round(d * 0.42)} color={k.fg} />
    </PressableScale>
  );
}

export function TextLink({ label, onPress, tone = "accent" }: { label: string; onPress: () => void; tone?: "accent" | "muted" | "danger" }) {
  const color = { accent: colors.accent, muted: colors.muted, danger: colors.danger }[tone];
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
      <Text style={[styles.linkText, { color }]}>{label}</Text>
    </Pressable>
  );
}

// --- inputs ---------------------------------------------------------------------

export function Field({
  label,
  hint,
  error,
  icon,
  style,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: space[2] }, style]}>
      <T v="secondary" style={{ color: colors.fg, fontFamily: fonts.semibold }}>{label}</T>
      <View style={[styles.input, focused && styles.inputFocused, error ? { borderColor: colors.danger } : null]}>
        {icon && <Icon name={icon} size={18} color={colors.faint} />}
        <TextInput
          {...input}
          accessibilityLabel={input.accessibilityLabel ?? label}
          placeholderTextColor={colors.faint}
          onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
          style={styles.inputText}
        />
      </View>
      {error ? <InlineMessage tone="danger">{error}</InlineMessage> : hint ? <T v="caption">{hint}</T> : null}
    </View>
  );
}

export function SearchField({ value, onChangeText, placeholder = "Search", dark }: { value: string; onChangeText: (s: string) => void; placeholder?: string; dark?: boolean }) {
  return (
    <View style={[styles.search, dark && { backgroundColor: colors.glassLight }]}>
      <Icon name="search" size={18} color={dark ? colors.onDarkMuted : colors.faint} />
      <TextInput
        accessibilityLabel={placeholder}
        style={[styles.searchInput, dark && { color: colors.onDark }]}
        placeholder={placeholder}
        placeholderTextColor={dark ? colors.onDarkFaint : colors.faint}
        value={value}
        onChangeText={onChangeText}
        autoCorrect={false}
      />
      {value.length > 0 && (
        <Pressable accessibilityLabel="Clear search" onPress={() => onChangeText("")} hitSlop={10}>
          <Icon name="close" size={16} color={dark ? colors.onDarkMuted : colors.faint} />
        </Pressable>
      )}
    </View>
  );
}

// --- identity -------------------------------------------------------------------

export function initials(name: string): string {
  return name.trim().split(/\s+/).filter((w) => /\p{L}/u.test(w[0] ?? "")).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}

/** One avatar treatment everywhere: a tonal monogram, never a random colour. */
export function Avatar({ name, size: d = size.avatarMd, dark, ring }: { name: string; size?: number; dark?: boolean; ring?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        styles.avatar,
        { width: d, height: d, borderRadius: d / 2, backgroundColor: dark ? colors.pineRaised : colors.sageSoft },
        dark && { borderWidth: 1, borderColor: colors.pineLine },
        ring && { borderWidth: Math.max(2, d / 40), borderColor: colors.live },
      ]}
    >
      <Text style={{ color: dark ? colors.live : colors.forest, fontFamily: fonts.bold, fontSize: d * 0.36, lineHeight: d * 0.48, letterSpacing: -0.02 * d * 0.36 }}>
        {initials(name)}
      </Text>
    </View>
  );
}

// --- grouped lists --------------------------------------------------------------

/** Grouped section: optional label, then rows on a white rounded surface. */
export function Group({ title, children, footer, style, action }: { title?: string; children: ReactNode; footer?: string; style?: StyleProp<ViewStyle>; action?: ReactNode }) {
  return (
    <View style={[{ gap: space[2] }, style]}>
      {(title || action) && (
        <View style={styles.groupHead}>
          {title && <T v="label" accessibilityRole="header">{title}</T>}
          {action}
        </View>
      )}
      <View style={styles.group}>{children}</View>
      {footer && <T v="caption" style={{ paddingHorizontal: space[1] }}>{footer}</T>}
    </View>
  );
}

export function Row({
  icon,
  tone = "accent",
  left,
  title,
  titleStyle,
  subtitle,
  subtitleTone,
  subtitleLines = 2,
  right,
  onPress,
  last,
  accessibilityLabel,
}: {
  icon?: IconName;
  tone?: "accent" | "neutral" | "danger" | "forest";
  left?: ReactNode;
  title: string;
  titleStyle?: StyleProp<TextStyle>;
  subtitle?: string;
  subtitleTone?: "danger";
  subtitleLines?: number;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  accessibilityLabel?: string;
}) {
  const t = {
    accent: { bg: colors.accentSoft, fg: colors.accent },
    neutral: { bg: colors.surfaceMuted, fg: colors.fg },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    forest: { bg: colors.forest, fg: colors.live },
  }[tone];
  const body = (
    <View style={styles.row}>
      {left ??
        (icon && (
          <View style={[styles.rowIcon, { backgroundColor: t.bg }]}>
            <Icon name={icon} size={18} color={t.fg} />
          </View>
        ))}
      <View style={[styles.rowText, !last && styles.rowDivider]}>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="bodyStrong" numberOfLines={1} style={titleStyle}>{title}</T>
          {subtitle && <T v="secondary" numberOfLines={subtitleLines} style={subtitleTone === "danger" ? { color: colors.danger } : undefined}>{subtitle}</T>}
        </View>
        {right ?? (onPress && <Icon name="chevronRight" size={18} color={colors.faint} />)}
      </View>
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => pressed && { backgroundColor: colors.surfaceMuted }}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

export function Card({ children, style, dark }: { children: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean }) {
  return <View style={[styles.card, dark && styles.cardDark, style]}>{children}</View>;
}

/** Small rounded label: languages, statuses. */
export function Chip({ label, icon, tone = "neutral", onPress, chevron, accessibilityLabel }: { label: string; icon?: IconName; tone?: "neutral" | "accent" | "live" | "glass" | "warning"; onPress?: () => void; /** Show the dropdown chevron without being a button (when a parent handles the press). */ chevron?: boolean; accessibilityLabel?: string }) {
  const t = {
    neutral: { bg: colors.surfaceMuted, fg: colors.fg },
    accent: { bg: colors.accentSoft, fg: colors.accent },
    live: { bg: colors.liveSoft, fg: colors.forest },
    glass: { bg: colors.glassLight, fg: colors.onDark },
    warning: { bg: colors.warningSoft, fg: colors.warning },
  }[tone];
  const body = (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      {icon && <Icon name={icon} size={14} color={t.fg} />}
      <Text style={[styles.chipText, { color: t.fg }]} numberOfLines={1}>{label}</Text>
      {(onPress || chevron) && <Icon name="chevronDown" size={14} color={t.fg} />}
    </View>
  );
  return onPress ? (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} style={{ alignSelf: "flex-start" }}>
      {body}
    </PressableScale>
  ) : (
    body
  );
}

/** Pulsing dot for "live" states (translation on, speaking). */
export function LiveDot({ color = colors.live, size: d = 8 }: { color?: string; size?: number }) {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={{ width: d, height: d }}>
      <Animated.View style={{ position: "absolute", width: d, height: d, borderRadius: d / 2, backgroundColor: color, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }} />
      <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: color }} />
    </View>
  );
}

// --- feedback -------------------------------------------------------------------

export function InlineMessage({ children, tone = "danger", dark }: { children: ReactNode; tone?: "danger" | "warning" | "info"; dark?: boolean }) {
  if (!children) return null;
  const t = {
    danger: { bg: colors.dangerSoft, fg: colors.danger, icon: "alert" as const },
    warning: { bg: colors.warningSoft, fg: colors.warning, icon: "alert" as const },
    info: { bg: colors.accentSoft, fg: colors.accent, icon: "checkCircle" as const },
  }[tone];
  return (
    <View accessibilityRole="alert" style={[styles.message, { backgroundColor: dark ? colors.glassLight : t.bg }]}>
      <Icon name={t.icon} size={16} color={dark ? colors.onDark : t.fg} />
      <T v="secondary" style={{ flex: 1, color: dark ? colors.onDark : t.fg }}>{children}</T>
    </View>
  );
}

/** Kept for older call sites: renders nothing when empty. */
export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <InlineMessage tone="danger">{children}</InlineMessage> : null;
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon name={icon} size={26} color={colors.accent} />
      </View>
      <T v="title3" style={{ textAlign: "center" }}>{title}</T>
      {body && <T v="body" style={{ textAlign: "center", maxWidth: 320 }}>{body}</T>}
      {action}
    </View>
  );
}

export function Loading({ label, dark }: { label?: string; dark?: boolean }) {
  return (
    <View style={[styles.loading, { backgroundColor: dark ? colors.pine : colors.bg }]} accessibilityRole="progressbar" accessibilityLabel={label ?? "Loading"}>
      <ActivityIndicator color={dark ? colors.live : colors.accent} />
      {label && <T v="secondary" style={dark ? { color: colors.onDarkMuted } : undefined}>{label}</T>}
    </View>
  );
}

// --- sheets ---------------------------------------------------------------------

/**
 * Bottom sheet: dimmed backdrop fades in while the panel slides up. Tapping the
 * backdrop, the close button or Android back all call onClose.
 */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  dark,
  full,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  dark?: boolean;
  /** Tall sheet for long lists (language picker). */
  full?: boolean;
}) {
  const insets = useSafeAreaInsets();
  // `open` stays true after `visible` turns off until the exit animation finishes.
  // Only ever set from animation callbacks, so no state changes during render or in effect bodies.
  const [open, setOpen] = useState(visible);
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let live = true;
    if (visible) {
      Animated.timing(progress, { toValue: 1, duration: motion.duration.slow, easing: Easing.bezier(...(motion.easing.out as [number, number, number, number])), useNativeDriver: true }).start(() => {
        if (live) setOpen(true);
      });
    } else {
      Animated.timing(progress, { toValue: 0, duration: motion.duration.base, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
        if (live) setOpen(false);
      });
    }
    return () => {
      live = false;
    };
  }, [visible, progress]);

  return (
    <Modal visible={visible || open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
      </Animated.View>
      <View style={styles.sheetHost} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: dark ? colors.forest : colors.bg, paddingBottom: insets.bottom + space[4], maxHeight: "92%" },
            full && { height: "88%" },
            { transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }) }] },
          ]}
        >
          <View style={[styles.handle, dark && { backgroundColor: colors.pineLine }]} />
          <View style={styles.sheetHead}>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="title3" accessibilityRole="header" style={dark ? { color: colors.onDark } : undefined}>{title}</T>
              {subtitle && <T v="secondary" style={dark ? { color: colors.onDarkMuted } : undefined}>{subtitle}</T>}
            </View>
            <IconButton icon="close" label="Close" kind={dark ? "glass" : "surface"} size={36} iconSize={18} onPress={onClose} />
          </View>
          <View style={full ? { flex: 1 } : undefined}>{children}</View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: gutter, gap: space[4] },
  header: { flexDirection: "row", alignItems: "flex-start", gap: space[3], paddingTop: space[2] },
  wordmark: { flexDirection: "row", alignItems: "center", gap: space[2] },
  wordmarkGlyph: { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" },
  wordmarkText: { fontFamily: fonts.heavy, fontSize: 21, lineHeight: 26, letterSpacing: -0.8, color: colors.forest },
  button: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  link: { paddingVertical: space[2], alignSelf: "center" },
  linkText: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  input: { flexDirection: "row", alignItems: "center", gap: space[2], minHeight: size.input, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: space[4] },
  inputFocused: { borderColor: colors.accent, borderWidth: 1.5 },
  inputText: { flex: 1, fontFamily: fonts.medium, fontSize: 17, color: colors.fg, paddingVertical: space[3], outlineWidth: 0 },
  search: { flexDirection: "row", alignItems: "center", gap: space[2], backgroundColor: colors.surfaceMuted, borderRadius: radius.md, paddingHorizontal: space[3], height: 44 },
  searchInput: { flex: 1, fontSize: 16, fontFamily: fonts.medium, color: colors.fg, paddingVertical: 0, outlineWidth: 0 },
  avatar: { alignItems: "center", justifyContent: "center" },
  groupHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space[1] },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: space[4], gap: space[3], minHeight: 64 },
  rowIcon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, flexDirection: "row", alignItems: "center", gap: space[2], paddingVertical: space[3], paddingRight: space[4] },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space[4], borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  cardDark: { backgroundColor: colors.forest, borderColor: colors.pineLine },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: space[3], alignSelf: "flex-start" },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  message: { flexDirection: "row", alignItems: "flex-start", gap: space[2], borderRadius: radius.md, paddingVertical: space[3], paddingHorizontal: space[3] },
  empty: { alignItems: "center", gap: space[3], paddingVertical: space[8], paddingHorizontal: space[4] },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: space[1] },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: space[3] },
  sheetHost: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: gutter, paddingTop: space[2] },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: space[3] },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: space[3], marginBottom: space[4] },
});
