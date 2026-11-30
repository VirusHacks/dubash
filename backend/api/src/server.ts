import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { openDb } from "./db.ts";
import { firebaseFromJson, livekitFromEnv } from "./wiring.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;

const dbPath = env.DB_PATH || "data/dubash.sqlite";
mkdirSync(dirname(dbPath), { recursive: true });

// Service-account key: a file path (local), or base64 JSON in an env var (containers).
const saPath = env.FIREBASE_SERVICE_ACCOUNT;
const saJson = env.FIREBASE_SERVICE_ACCOUNT_B64
  ? Buffer.from(env.FIREBASE_SERVICE_ACCOUNT_B64, "base64").toString("utf8")
  : saPath && existsSync(saPath)
    ? readFileSync(saPath, "utf8")
    : null;

const firebase = firebaseFromJson(saJson);
const livekit = livekitFromEnv(env);
const missing = [
  ...(saJson ? [] : ["FIREBASE_SERVICE_ACCOUNT / FIREBASE_SERVICE_ACCOUNT_B64"]),
  ...(livekit ? [] : ["LIVEKIT_URL/LIVEKIT_API_KEY/LIVEKIT_API_SECRET"]),
];

const app = createApp({
  db: openDb(dbPath),
  ...firebase,
  devAuth: env.DEV_AUTH === "1",
  livekit,
  ringTimeoutMs: 30_000,
  useTimers: true,
});

const port = Number(env.PORT || 8787);
serve({ fetch: app.fetch, port, hostname: "0.0.0.0" }, () => {
  console.log(`dubash-api listening on http://0.0.0.0:${port}`);
  if (missing.length) console.warn(`not configured (those routes return 503): ${missing.join(", ")}`);
  if (env.DEV_AUTH === "1") console.warn("DEV_AUTH=1: X-Dev-Uid headers accepted — never enable in production");
});
