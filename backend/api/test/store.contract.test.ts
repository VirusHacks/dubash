/**
 * The same behaviour from both stores. DynamoDB runs only when DYNAMO_ENDPOINT
 * points at DynamoDB Local:
 *   docker run -d -p 8000:8000 amazon/dynamodb-local
 *   DYNAMO_ENDPOINT=http://localhost:8000 pnpm test
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { openDb } from "../src/db.ts";
import { dynamoStore } from "../src/dynamo.ts";
import { hashPhone } from "../src/phone.ts";
import type { Store } from "../src/store.ts";

const endpoint = process.env.DYNAMO_ENDPOINT;

async function freshDynamo(): Promise<Store> {
  const table = `dubash-test-${Math.random().toString(36).slice(2, 8)}`;
  const client = new DynamoDBClient({ endpoint, region: "local", credentials: { accessKeyId: "x", secretAccessKey: "x" } });
  await client.send(
    new CreateTableCommand({
      TableName: table,
      AttributeDefinitions: [{ AttributeName: "pk", AttributeType: "S" }],
      KeySchema: [{ AttributeName: "pk", KeyType: "HASH" }],
      BillingMode: "PAY_PER_REQUEST",
    }),
  );
  process.env.AWS_ACCESS_KEY_ID ??= "x";
  process.env.AWS_SECRET_ACCESS_KEY ??= "x";
  return dynamoStore(table, { endpoint, region: "local" });
}

const stores: [string, () => Promise<Store>][] = [["sqlite", async () => openDb(":memory:")]];
if (endpoint) stores.push(["dynamodb", freshDynamo]);

for (const [name, make] of stores) {
  describe(`store contract: ${name}`, () => {
    test("profiles, phone ownership, push token", async () => {
      const s = await make();
      await s.upsertUser({ uid: "u1", phone: "+919840012345", name: "Lakshmi", lang: "ta" });
      await s.upsertUser({ uid: "u1", phone: "+919840012345", name: "Lakshmi Amma", lang: "ta" });
      assert.equal((await s.getUser("u1"))?.name, "Lakshmi Amma");
      assert.equal((await s.getUserByPhone("+919840012345"))?.uid, "u1");
      assert.equal(await s.getUser("nobody"), null);
      assert.equal(await s.setPushToken("u1", "tok"), true);
      assert.equal(await s.setPushToken("nobody", "tok"), false);
      // Profile edits keep the push token.
      await s.upsertUser({ uid: "u1", phone: "+919840012345", name: "L", lang: "ta" });
      assert.equal((await s.getUser("u1"))?.pushToken, "tok");
    });

    test("contact matching excludes self and unknown hashes, sorted by name", async () => {
      const s = await make();
      await s.upsertUser({ uid: "a", phone: "+919000000001", name: "Zoya", lang: "hi" });
      await s.upsertUser({ uid: "b", phone: "+919000000002", name: "Arjun", lang: "ta" });
      await s.upsertUser({ uid: "me", phone: "+919000000003", name: "Me", lang: "en" });
      const hashes = ["+919000000001", "+919000000002", "+919000000003"].map(hashPhone).concat(["unknown"]);
      assert.deepEqual((await s.matchHashes(hashes, "me")).map((u) => u.name), ["Arjun", "Zoya"]);
      assert.deepEqual(await s.matchHashes([], "me"), []);
    });

    test("calls: create, guarded status changes, delete", async () => {
      const s = await make();
      const before = Date.now();
      const c = await s.createCall({ callerUid: "a", calleeUid: "b", video: true });
      assert.equal(c.room, `call-${c.id}`);
      assert.ok(c.createdMs >= before);
      assert.equal((await s.getCall(c.id))?.video, true);
      assert.equal(await s.setCallStatus(c.id, "accepted", ["ringing"]), true);
      assert.equal(await s.setCallStatus(c.id, "missed", ["ringing"]), false);
      assert.equal(await s.setCallStatus(c.id, "ended", ["ringing", "accepted"]), true);
      assert.equal((await s.getCall(c.id))?.status, "ended");
      await s.deleteCall(c.id);
      assert.equal(await s.getCall(c.id), null);
    });
  });
}
