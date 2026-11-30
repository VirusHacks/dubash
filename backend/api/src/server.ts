import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { serve } from "@hono/node-server";
import { cert, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";
import { createApp, type Deps } from "./app.ts";
import { openDb } from "./db.ts";
import { createLiveKit } from "./livekit.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;

const dbPath = env.DB_PATH || "data/dubash.sqlite";
mkdirSync(dirname(dbPath), { recursive: true });

const missing: string[] = [];

let firebase: Pick<Deps, "verifyIdToken" | "push"> = { verifyIdToken: null, push: null };
const saPath = env.FIREBASE_SERVICE_ACCOUNT;
if (saPath && existsSync(saPath)) {
  const fb = initializeApp({ credential: cert(JSON.parse(readFileSync(saPath, "utf8")) as ServiceAccount) });
  const auth = getAuth(fb);
  const messaging = getMessaging(fb);
  firebase = {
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
} else {
  missing.push("FIREBASE_SERVICE_ACCOUNT");
}

const livekit =
  env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET
    ? createLiveKit({ url: env.LIVEKIT_URL, apiKey: env.LIVEKIT_API_KEY, apiSecret: env.LIVEKIT_API_SECRET })
    : (missing.push("LIVEKIT_URL/LIVEKIT_API_KEY/LIVEKIT_API_SECRET"), null);

const app = createApp({
  db: openDb(dbPath),
  ...firebase,
  devAuth: env.DEV_AUTH === "1",
  livekit,
  ringTimeoutMs: 30_000,
});

const port = Number(env.PORT || 8787);
serve({ fetch: app.fetch, port, hostname: "0.0.0.0" }, () => {
  console.log(`dubash-api listening on http://0.0.0.0:${port}`);
  if (missing.length) console.warn(`not configured (those routes return 503): ${missing.join(", ")}`);
  if (env.DEV_AUTH === "1") console.warn("DEV_AUTH=1: X-Dev-Uid headers accepted — never enable in production");
});
