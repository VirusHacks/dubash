import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";

test("upsert user and match by hash", async () => {
  const db = openDb(":memory:");
  await db.upsertUser({ uid: "u1", phone: "+919840012345", name: "Lakshmi", lang: "ta" });
  await db.upsertUser({ uid: "u2", phone: "+919000000001", name: "Rahul", lang: "en" });
  await db.upsertUser({ uid: "u1", phone: "+919840012345", name: "Lakshmi Amma", lang: "ta" });
  const u1 = (await db.getUser("u1"))!;
  assert.equal(u1.name, "Lakshmi Amma");
  const matches = await db.matchHashes([u1.phoneHash, "nope"], "u2");
  assert.deepEqual(matches.map((m) => m.uid), ["u1"]);
  assert.deepEqual(await db.matchHashes([u1.phoneHash], "u1"), []); // never yourself
  assert.equal((await db.getUserByPhone("+919840012345"))?.uid, "u1");
});

test("push token stored", async () => {
  const db = openDb(":memory:");
  await db.upsertUser({ uid: "u1", phone: "+919840012345", name: "L", lang: "ta" });
  assert.equal(await db.setPushToken("u1", "fcm-token"), true);
  assert.equal((await db.getUser("u1"))!.pushToken, "fcm-token");
  assert.equal(await db.setPushToken("nobody", "x"), false);
});

test("call lifecycle", async () => {
  const db = openDb(":memory:");
  const before = Date.now();
  const call = await db.createCall({ callerUid: "a", calleeUid: "b", video: true });
  assert.equal(call.status, "ringing");
  assert.equal(call.room, `call-${call.id}`);
  assert.ok(call.createdMs >= before);
  assert.equal(await db.setCallStatus(call.id, "accepted", ["ringing"]), true);
  assert.equal(await db.setCallStatus(call.id, "missed", ["ringing"]), false); // guarded
  assert.equal((await db.getCall(call.id))!.status, "accepted");
});
