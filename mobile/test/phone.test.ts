/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { contactNumbers, normalizePhone } from "../src/lib/phone.ts";

test("same normalisation as backend/api", () => {
  for (const raw of ["098400 12345", "+91 98400-12345", "9840012345", "+919840012345"]) {
    assert.equal(normalizePhone(raw), "+919840012345", raw);
  }
  assert.equal(normalizePhone("hello"), null);
});

test("contact numbers are de-duplicated and junk dropped", () => {
  assert.deepEqual(contactNumbers(["98400 12345", "+919840012345", undefined, "12"]), ["+919840012345"]);
});
