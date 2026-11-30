// Entry: set up WebRTC globals and call handling before Expo Router renders,
// so a call answered from the lock screen (app killed) is handled on cold start.
import { registerGlobals } from "@livekit/react-native";
import { installCallHandlers } from "./src/call/callController";

registerGlobals();
installCallHandlers();

// Must be imported last (Expo Router docs).
import "expo-router/entry";
