import Ionicons from "@expo/vector-icons/Ionicons";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { INDIAN_LANGUAGES } from "../lib/languages";
import { colors, fonts, space } from "../theme";

/** India's 22 scheduled languages + English, each shown in its own script first. */
export function LanguageList({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <FlatList
      data={INDIAN_LANGUAGES}
      keyExtractor={(l) => l.code}
      style={styles.list}
      renderItem={({ item, index }) => {
        const selected = item.code === value;
        return (
          <Pressable
            onPress={() => onChange(item.code)}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.grouped }]}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
          >
            <View style={[styles.inner, index < INDIAN_LANGUAGES.length - 1 && styles.divider]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.native, selected && { color: colors.indigo }]}>{item.nativeName}</Text>
                {item.nativeName !== item.name && <Text style={styles.name}>{item.name}</Text>}
              </View>
              {selected && <Ionicons name="checkmark-circle" size={24} color={colors.indigo} />}
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.card, borderRadius: 18 },
  row: { paddingLeft: space.lg },
  inner: { flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingRight: space.lg },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  native: { fontFamily: fonts.semibold, fontSize: 19, lineHeight: 28, color: colors.fg },
  name: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 18, color: colors.muted },
});
