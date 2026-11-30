import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";

test("upsert user and match by hash", () => {
  const db = openDb(":memory:");
  db.upsertUser({ uid: "u1", phone: "+919840012345", name: "Lakshmi", lang: "ta" });
  db.upsertUser({ uid: "u2", phone: "+919000000001", name: "Rahul", lang: "en" });
  db.upsertUser({ uid: "u1", phone: "+919840012345", name: "Lakshmi Amma", lang: "ta" });
  const u1 = db.getUser("u1")!;
  assert.equal(u1.name, "Lakshmi Amma");
  const matches = db.matchHashes([u1.phoneHash, "nope"], "u2");
  assert.deepEqual(matches.map((m) => m.uid), ["u1"]);
  assert.deepEqual(db.matchHashes([u1.phoneHash], "u1"), []); // never yourself
});

test("push token stored", () => {
  const db = openDb(":memory:");
  db.upsertUser({ uid: "u1", phone: "+919840012345", name: "L", lang: "ta" });
  db.setPushToken("u1", "fcm-token");
  assert.equal(db.getUser("u1")!.pushToken, "fcm-token");
});

test("call lifecycle", () => {
  const db = openDb(":memory:");
  const call = db.createCall({ callerUid: "a", calleeUid: "b", video: true });
  assert.equal(call.status, "ringing");
  assert.equal(call.room, `call-${call.id}`);
  assert.equal(db.setCallStatus(call.id, "accepted", ["ringing"]), true);
  assert.equal(db.setCallStatus(call.id, "missed", ["ringing"]), false); // guarded
  assert.equal(db.getCall(call.id)!.status, "accepted");
});
