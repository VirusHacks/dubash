import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { INDIAN_LANGUAGES } from "../lib/languages";
import { colors, fonts, radius, scriptLineHeight, space } from "../theme";
import { Icon } from "./Icon";
import { SearchField, T } from "./ui";

/**
 * India's 22 scheduled languages + English, each shown in its own script first.
 * `dark` renders on forest (in-call sheets); `exclude` hides a code (e.g. your own
 * language when picking the other person's).
 */
export function LanguageList({
  value,
  onChange,
  dark,
  exclude,
}: {
  value: string;
  onChange: (code: string) => void;
  dark?: boolean;
  exclude?: string;
}) {
  const [query, setQuery] = useState("");
  const data = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INDIAN_LANGUAGES.filter(
      (l) => l.code !== exclude && (!q || l.name.toLowerCase().includes(q) || l.nativeName.includes(query.trim())),
    );
  }, [query, exclude]);

  const fg = dark ? colors.onDark : colors.fg;
  const muted = dark ? colors.onDarkMuted : colors.muted;

  return (
    <View style={styles.wrap}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search languages" dark={dark} />
      <FlatList
        data={data}
        keyExtractor={(l) => l.code}
        keyboardShouldPersistTaps="handled"
        style={[styles.list, dark ? styles.listDark : styles.listLight]}
        contentContainerStyle={{ paddingVertical: space[1] }}
        ListEmptyComponent={<T v="secondary" style={[styles.none, { color: muted }]}>No language matches “{query}”.</T>}
        renderItem={({ item, index }) => {
          const selected = item.code === value;
          const showName = item.nativeName !== item.name;
          return (
            <Pressable
              onPress={() => onChange(item.code)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={showName ? `${item.name}, ${item.nativeName}` : item.name}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: dark ? colors.glassLight : colors.surfaceMuted }]}
            >
              <View style={[styles.inner, index < data.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: dark ? colors.pineLine : colors.line }]}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.native, { color: selected ? (dark ? colors.live : colors.accent) : fg }]}
                    numberOfLines={1}
                  >
                    {item.nativeName}
                  </Text>
                  {showName && <Text style={[styles.name, { color: muted }]}>{item.name}</Text>}
                </View>
                {selected ? (
                  <View style={[styles.check, { backgroundColor: dark ? colors.live : colors.accent }]}>
                    <Icon name="check" size={14} color={dark ? colors.forest : colors.white} strokeWidth={2.5} />
                  </View>
                ) : (
                  <View style={[styles.radio, { borderColor: dark ? colors.pineLine : colors.line }]} />
                )}
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: space[3] },
  list: { borderRadius: radius.lg, flex: 1 },
  listLight: { backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  listDark: { backgroundColor: colors.pineRaised },
  row: { paddingLeft: space[4] },
  inner: { flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[2], paddingRight: space[4], minHeight: 60 },
  native: { fontFamily: fonts.semibold, fontSize: 19, lineHeight: scriptLineHeight(19) },
  name: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 },
  none: { padding: space[4], textAlign: "center" },
});
