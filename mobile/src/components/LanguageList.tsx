import { FlatList, Pressable, StyleSheet, Text } from "react-native";
import { INDIAN_LANGUAGES } from "../lib/languages";
import { colors } from "../theme";

/** Indian languages (incl. English) with native script — the ones Dubash is for. */
export function LanguageList({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <FlatList
      data={INDIAN_LANGUAGES}
      keyExtractor={(l) => l.code}
      renderItem={({ item }) => {
        const selected = item.code === value;
        return (
          <Pressable
            onPress={() => onChange(item.code)}
            style={[styles.row, selected && styles.selected]}
            accessibilityState={{ selected }}
          >
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.native}>{item.nativeName !== item.name ? item.nativeName : ""}</Text>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  selected: { backgroundColor: "#F3EEE6", borderRadius: 10 },
  name: { fontSize: 16, color: colors.fg },
  native: { fontSize: 16, color: colors.muted },
});
