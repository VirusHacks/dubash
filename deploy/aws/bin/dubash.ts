import { App } from "aws-cdk-lib";
import { DubashStack } from "../lib/dubash-stack";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is required (deploy.sh loads it from backend/translator/.env.local)`);
  return v;
}

const app = new App();
new DubashStack(app, "Dubash", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.DUBASH_REGION ?? "ap-south-1" },
  description: "Dubash: live-dubbed calls for Indian languages (web + call API)",
  livekit: { url: need("LIVEKIT_URL"), apiKey: need("LIVEKIT_API_KEY"), apiSecret: need("LIVEKIT_API_SECRET") },
  firebaseParam: "/dubash/firebase-service-account",
  budgetEmail: process.env.BUDGET_EMAIL || undefined,
});
