import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { colors } from "../../theme";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.fg,
        tabBarInactiveTintColor: colors.faint,
        // No fixed height: the navigator adds the Android gesture-bar inset itself.
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{ title: "Home", tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "home" : "home-outline"} size={24} color={color as string} /> }}
      />
      <Tabs.Screen
        name="together"
        options={{ title: "Face to face", tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "people" : "people-outline"} size={24} color={color as string} /> }}
      />
      <Tabs.Screen
        name="calls"
        options={{ title: "Calls", tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "call" : "call-outline"} size={24} color={color as string} /> }}
      />
    </Tabs>
  );
}
