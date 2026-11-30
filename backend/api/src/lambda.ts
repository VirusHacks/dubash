/**
 * AWS Lambda entry (Function URL). Storage: DynamoDB (TABLE_NAME). The Firebase
 * service-account JSON lives in SSM Parameter Store (FIREBASE_SA_PARAM,
 * SecureString) because Lambda env vars are capped at 4 KB. Lambda freezes
 * between requests, so missed calls are detected when a call is next read
 * (useTimers: false) — the caller's app polls every 2 s while ringing.
 */
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { Hono } from "hono";
import { handle } from "hono/aws-lambda";
import { createApp } from "./app.ts";
import { dynamoStore } from "./dynamo.ts";
import { firebaseFromJson, livekitFromEnv } from "./wiring.ts";

async function build() {
  const env = process.env;
  let saJson: string | null = null;
  if (env.FIREBASE_SA_PARAM) {
    const res = await new SSMClient({}).send(new GetParameterCommand({ Name: env.FIREBASE_SA_PARAM, WithDecryption: true }));
    saJson = res.Parameter?.Value ?? null;
  }
  const app = createApp({
    db: dynamoStore(env.TABLE_NAME ?? "dubash"),
    ...firebaseFromJson(saJson),
    devAuth: false,
    livekit: livekitFromEnv(env),
    ringTimeoutMs: 30_000,
    useTimers: false,
  });
  // Served at the Function URL root (Android app) and under /api via
  // CloudFront (web app on the same domain: /api/web-token, no CORS needed).
  const root = new Hono();
  root.route("/api", app);
  root.route("/", app);
  return handle(root);
}

let ready: ReturnType<typeof build> | null = null;

export const handler: ReturnType<typeof handle> = async (event, context) => {
  ready ??= build();
  return (await ready)(event, context);
};
