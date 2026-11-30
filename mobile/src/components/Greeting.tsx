import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View } from "react-native";
import { colors, fonts, GREETINGS } from "../theme";
import { T } from "./ui";

/** "Hello" cycling through Indian scripts — the one moving thing on Home. */
export function Greeting() {
  const [i, setI] = useState(0);
  const [fade] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let reduce = false;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduce = v)).catch(() => {});
    const t = setInterval(() => {
      if (reduce) return setI((n) => (n + 1) % GREETINGS.length);
      Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => {
        setI((n) => (n + 1) % GREETINGS.length);
        Animated.timing(fade, { toValue: 1, duration: 360, useNativeDriver: true }).start();
      });
    }, 2600);
    return () => clearInterval(t);
  }, [fade]);

  const g = GREETINGS[i];
  return (
    <View style={styles.wrap} accessible accessibilityLabel="Hello in Indian languages">
      <Animated.View style={{ opacity: fade }}>
        <T style={styles.word} numberOfLines={1} adjustsFontSizeToFit>{g.text}</T>
        <T v="label" style={styles.caption}>Hello in {g.lang}</T>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: 118, justifyContent: "flex-end" },
  word: { fontFamily: fonts.heavy, fontSize: 60, lineHeight: 84, color: colors.fg },
  caption: { color: colors.indigo },
});
