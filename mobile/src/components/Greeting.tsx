import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import { colors, fonts, GREETINGS, scriptLineHeight } from "../theme";
import { T } from "./ui";

/** "Hello" cycling through Indian scripts: rises in, settles, rises out. */
export function Greeting({ dark, size = 64 }: { dark?: boolean; size?: number }) {
  const [i, setI] = useState(0);
  const [anim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let reduce = false;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduce = v)).catch(() => {});
    const t = setInterval(() => {
      if (reduce) return setI((n) => (n + 1) % GREETINGS.length);
      Animated.timing(anim, { toValue: 2, duration: 280, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
        setI((n) => (n + 1) % GREETINGS.length);
        anim.setValue(0);
        Animated.timing(anim, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      });
    }, 2800);
    return () => clearInterval(t);
  }, [anim]);

  const g = GREETINGS[i];
  const opacity = anim.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] });
  const translateY = anim.interpolate({ inputRange: [0, 1, 2], outputRange: [18, 0, -14] });
  return (
    <View style={{ minHeight: scriptLineHeight(size) + 24, justifyContent: "flex-end" }} accessible accessibilityLabel="Hello in Indian languages">
      <Animated.View style={{ opacity, transform: [{ translateY }] }}>
        <T
          style={[styles.word, { fontSize: size, lineHeight: scriptLineHeight(size), color: dark ? colors.onDark : colors.forest }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {g.text}
        </T>
        <T v="label" style={{ color: dark ? colors.live : colors.accent }}>Hello in {g.lang}</T>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  word: { fontFamily: fonts.heavy, letterSpacing: -1 },
});
