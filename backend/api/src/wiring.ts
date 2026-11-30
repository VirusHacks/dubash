/** Firebase + LiveKit setup shared by the Node server (Docker) and AWS Lambda. */
import { cert, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";
import type { Deps } from "./app.ts";
import { createLiveKit, type LiveKit } from "./livekit.ts";

export function firebaseFromJson(json: string | null): Pick<Deps, "verifyIdToken" | "push"> {
  if (!json) return { verifyIdToken: null, push: null };
  const fb = initializeApp({ credential: cert(JSON.parse(json) as ServiceAccount) });
  const auth = getAuth(fb);
  const messaging = getMessaging(fb);
  return {
    verifyIdToken: async (token) => {
      const claims = await auth.verifyIdToken(token);
      return { uid: claims.uid, phone: claims.phone_number ?? "" };
    },
    push: {
      send: async (token, data) => {
        // High priority so Android wakes the app to show the call; a ring is
        // useless after 30 s, so let FCM drop it instead of delivering late.
        await messaging.send({ token, data, android: { priority: "high", ttl: 30_000 } });
      },
    },
  };
}

export function livekitFromEnv(env: NodeJS.ProcessEnv): LiveKit | null {
  if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) return null;
  return createLiveKit({
    url: env.LIVEKIT_URL,
    publicUrl: env.LIVEKIT_PUBLIC_URL,
    apiKey: env.LIVEKIT_API_KEY,
    apiSecret: env.LIVEKIT_API_SECRET,
  });
}
