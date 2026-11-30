import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import { colors } from "../theme";

// Two voices meeting in the middle: sage on the left, mint on the right.
const HEIGHTS = [6, 10, 16, 12, 22, 30, 18, 26, 40, 28, 48, 36, 56, 44, 64, 52, 72, 60, 80, 68, 80, 60, 72, 52, 64, 44, 56, 36, 48, 28, 40, 26, 18, 30, 22, 12, 16, 10, 6];

/** Decorative brand waveform. Breathes slowly unless reduce-motion is on. Hidden from screen readers. */
export function Waveform({ height = 88 }: { height?: number }) {
  const [breath] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(breath, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(breath, { toValue: 0, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ]),
        );
        loop.start();
      })
      .catch(() => {});
    return () => loop?.stop();
  }, [breath]);

  const scaleY = breath.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] });
  const mid = Math.floor(HEIGHTS.length / 2);
  return (
    <View style={[styles.row, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {HEIGHTS.map((h, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bar,
            {
              height: (h / 80) * height,
              backgroundColor: i < mid ? colors.sage : colors.live,
              opacity: 0.18 + 0.5 * (1 - Math.abs(i - mid) / mid),
              transform: [{ scaleY }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  bar: { width: 3, borderRadius: 2 },
});
