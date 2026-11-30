import { Tabs } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../../components/Icon";
import { colors, fonts, radius } from "../../theme";

function icon(name: IconName) {
  function TabIcon({ focused }: { focused: boolean }) {
    return (
      <View
        style={{
          width: 60,
          height: 28,
          borderRadius: radius.pill,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: focused ? colors.accentSoft : "transparent",
        }}
      >
        <Icon name={name} size={21} color={focused ? colors.accent : colors.muted} strokeWidth={focused ? 2.1 : 1.75} />
      </View>
    );
  }
  return TabIcon;
}

export default function TabsLayout() {
  // Explicit height so the pill indicator and label both fit; the gesture-bar inset is added on top.
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.fg,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, height: 72 + insets.bottom, paddingTop: 8, paddingBottom: insets.bottom + 10 },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12, marginTop: 2 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="home" options={{ title: "Home", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="calls" options={{ title: "Calls", tabBarIcon: icon("phone") }} />
      <Tabs.Screen name="interpreter" options={{ title: "Interpreter", tabBarIcon: icon("interpreter") }} />
    </Tabs>
  );
}
