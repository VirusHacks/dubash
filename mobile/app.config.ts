/// <reference types="node" />
import { existsSync } from "node:fs";
import { readFileSync } from "node:fs";
import type { ExpoConfig } from "expo/config";

// google-services.json is per-developer and gitignored. Without it the app still
// builds and shows "Firebase not configured" instead of crashing.
const googleServices = "./google-services.json";
const hasFirebase = existsSync(googleServices);
/** OAuth web client id (client_type 3) — appears once Google sign-in is enabled in Firebase. */
function googleWebClientId(): string | undefined {
  if (!hasFirebase) return undefined;
  const json = JSON.parse(readFileSync(googleServices, "utf8"));
  const clients = json.client?.flatMap((c: { oauth_client?: unknown[]; services?: { appinvite_service?: { other_platform_oauth_client?: unknown[] } } }) => [
    ...(c.oauth_client ?? []),
    ...(c.services?.appinvite_service?.other_platform_oauth_client ?? []),
  ]) as { client_id: string; client_type: number }[];
  return clients.find((c) => c.client_type === 3)?.client_id;
}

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
      backgroundColor: "#142A24",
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
    [
      "expo-splash-screen",
      { image: "./assets/splash-icon.png", backgroundColor: "#142A24", imageWidth: 180 },
    ],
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
      ? [
          "@react-native-firebase/app",
          "@react-native-firebase/auth",
          "@react-native-google-signin/google-signin",
          "./plugins/withFirebaseBomPin",
        ]
      : []),
    "./plugins/withReleaseSigning",
    ["expo-audio", { microphonePermission: "Dubash uses the microphone so the other person can hear you, in their language." }],
  ],
  extra: { googleWebClientId: googleWebClientId() },
  experiments: { typedRoutes: false },
};

export default config;
