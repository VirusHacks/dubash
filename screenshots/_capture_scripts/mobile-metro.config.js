const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");
const config = getDefaultConfig(__dirname);
const s = (f) => path.join(__dirname, "web-stubs", f);
const STUB = {
  "@react-native-firebase/app": s("firebase-app.js"),
  "@react-native-firebase/auth": s("firebase-auth.js"),
  "@react-native-google-signin/google-signin": s("google-signin.js"),
  "expo-callkit-telecom": s("callkit.js"),
  "expo-contacts": s("contacts.js"),
  "@livekit/react-native": s("livekit-rn.js"),
  "livekit-client": s("livekit-client.js"),
  "react-native-web/dist/exports/PermissionsAndroid": s("permissions-android.js"),
};
const orig = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) => {
  if (/Permission|^react-native$/.test(name)) console.log("RESOLVE", platform, name);
  if (platform === "web" && STUB[name]) return { type: "sourceFile", filePath: STUB[name] };
  return (orig || ctx.resolveRequest)(ctx, name, platform);
};
module.exports = config;
