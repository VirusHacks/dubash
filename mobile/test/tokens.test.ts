/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("web and mobile use the same design tokens", () => {
  const canonical = read("../../design/tokens.json");
  assert.equal(read("../src/design/tokens.json"), canonical, "mobile copy is stale: run node scripts/sync-tokens.mjs");
  assert.equal(read("../../frontend/web/src/design/tokens.json"), canonical, "web copy is stale: run node scripts/sync-tokens.mjs");
});

test("every semantic colour points at a palette colour", () => {
  const t = JSON.parse(read("../../design/tokens.json"));
  for (const [name, ref] of Object.entries(t.semantic)) {
    assert.ok((ref as string) in t.color, `${name} -> ${ref}`);
  }
});
