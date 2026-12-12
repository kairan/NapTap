import assert from "node:assert/strict";
import { test } from "vitest";
import { SIGN_IN_CODE_LOCKOUT_MS, SIGN_IN_CODE_TTL_MS } from "../server/tokens.ts";
import { SIGN_IN_CODE_LOCKOUT_MINUTES, normalizeSignInCode } from "./code-format.ts";
import {
  PENDING_SIGN_IN_KEY,
  PENDING_SIGN_IN_TTL_MS,
  clearPendingSignIn,
  loadPendingSignIn,
  parsePendingSignIn,
  savePendingSignIn,
} from "./pending-sign-in.ts";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

test("the pending sign-in lifetime and lockout copy match the server's constants", () => {
  assert.equal(PENDING_SIGN_IN_TTL_MS, SIGN_IN_CODE_TTL_MS);
  assert.equal(SIGN_IN_CODE_LOCKOUT_MINUTES * 60_000, SIGN_IN_CODE_LOCKOUT_MS);
  assert.equal(normalizeSignInCode("482 910"), "482910");
  assert.equal(normalizeSignInCode("482-910"), "482910");
  assert.ok(normalizeSignInCode("12345") === null);
});

test("parsePendingSignIn accepts a live entry and rejects malformed or expired ones", () => {
  assert.deepEqual(parsePendingSignIn(JSON.stringify({ email: "a@b.co", expiresAt: 2_000 }), 1_000), {
    email: "a@b.co",
    expiresAt: 2_000,
  });
  assert.ok(parsePendingSignIn(JSON.stringify({ email: "a@b.co", expiresAt: 1_000 }), 1_000) === null);
  assert.ok(parsePendingSignIn(JSON.stringify({ email: "", expiresAt: 2_000 }), 1_000) === null);
  assert.ok(parsePendingSignIn("{bad json", 1_000) === null);
  assert.ok(parsePendingSignIn(null, 1_000) === null);
});

test("savePendingSignIn persists until expiry or clearPendingSignIn, and load drops stale data", () => {
  const storage = memoryStorage();
  savePendingSignIn("mae@b.co", 1_000, storage);
  assert.equal(loadPendingSignIn(1_000 + PENDING_SIGN_IN_TTL_MS - 1, storage)?.email, "mae@b.co");
  // Once expired, loading returns null and cleans up storage.
  assert.ok(loadPendingSignIn(1_000 + PENDING_SIGN_IN_TTL_MS, storage) === null);
  assert.ok(storage.getItem(PENDING_SIGN_IN_KEY) === null);

  savePendingSignIn("mae@b.co", 2_000, storage);
  clearPendingSignIn(storage);
  assert.ok(storage.getItem(PENDING_SIGN_IN_KEY) === null);
});
