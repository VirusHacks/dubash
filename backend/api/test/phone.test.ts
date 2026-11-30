import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { hashPhone, normalizePhone } from "../src/phone.ts";

const EXPECTED = createHash("sha256").update("+919840012345").digest("hex");

test("Indian formats normalise to the same E.164 number", () => {
  for (const raw of ["098400 12345", "+91 98400-12345", "9840012345", "+919840012345", "91 98400 12345"]) {
    assert.equal(normalizePhone(raw), "+919840012345", raw);
  }
});

test("foreign numbers keep their country code", () => {
  assert.equal(normalizePhone("+1 415 555 1234"), "+14155551234");
});

test("junk is rejected", () => {
  assert.equal(normalizePhone("hello"), null);
  assert.equal(normalizePhone("123"), null);
});

test("hash is sha256 hex of E.164", () => {
  // echo -n "+919840012345" | shasum -a 256
  assert.equal(hashPhone("+919840012345"), EXPECTED);
  assert.match(hashPhone("+919840012345"), /^[0-9a-f]{64}$/);
  assert.notEqual(hashPhone("+919840012345"), hashPhone("+919840012346"));
});
