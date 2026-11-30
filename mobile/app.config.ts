/// <reference types="node" />
import { existsSync } from "node:fs";
import type { ExpoConfig } from "expo/config";

// google-services.json is per-developer and gitignored. Without it the app still
// builds and shows "Firebase not configured" instead of crashing.
const googleServices = "./google-services.json";
const hasFirebase = existsSync(googleServices);
if (!hasFirebase) {
  console.warn("[dubash] mobile/google-services.json missing — sign-in and ringing disabled.");
}

const config: ExpoConfig = {
  name: "Dubash",
  slug: "dubash",
  scheme: "dubash",
  version: "0.1.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  android: {
    package: "in.dubash.app",
    adaptiveIcon: {
      backgroundColor: "#1A1917",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    ...(hasFirebase ? { googleServicesFile: googleServices } : {}),
    permissions: ["android.permission.USE_FULL_SCREEN_INTENT"],
    // Dubash only reads contacts and never touches shared storage.
    blockedPermissions: [
      "android.permission.WRITE_CONTACTS",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
  },
  plugins: [
    "expo-router",
    ["expo-build-properties", { android: { minSdkVersion: 26 } }],
    [
      "expo-contacts",
      {
        contactsPermission:
          "Dubash shows which of your contacts are on Dubash. Numbers are hashed on your phone and never stored.",
      },
    ],
    "expo-notifications",
    "@livekit/react-native-expo-plugin",
    [
      "@config-plugins/react-native-webrtc",
      {
        cameraPermission: "Dubash uses the camera for video calls.",
        microphonePermission: "Dubash uses the microphone so the other person can hear you, in their language.",
      },
    ],
    [
      "expo-callkit-telecom",
      { supportsVideo: true, incomingCallTimeout: 35, includesCallsInRecents: true },
    ],
    ...(hasFirebase
      ? ["@react-native-firebase/app", "@react-native-firebase/auth", "./plugins/withFirebaseBomPin"]
      : []),
  ],
  experiments: { typedRoutes: false },
};

export default config;
