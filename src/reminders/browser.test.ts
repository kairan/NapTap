// @vitest-environment happy-dom
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test, vi } from "vitest";
import { currentSubscription, madeWith, subscribe, unsubscribe } from "./browser.ts";

// A VAPID public key is 65 bytes, 87 base64url characters: one `=` short of a multiple of four.
const keyBytes = new Uint8Array(randomBytes(65));
const key = Buffer.from(keyBytes).toString("base64url");
const otherKey = Buffer.from(randomBytes(65)).toString("base64url");

type FakeSubscription = {
  options: { applicationServerKey: ArrayBuffer | null; userVisibleOnly: boolean };
  unsubscribe: () => Promise<boolean>;
};

const push = vi.hoisted(() => ({ held: null as FakeSubscription | null, kept: false, subscribed: 0 }));

function subscriptionWith(bytes: Uint8Array | null): FakeSubscription {
  const own: FakeSubscription = {
    options: { applicationServerKey: bytes ? (bytes.slice().buffer as ArrayBuffer) : null, userVisibleOnly: true },
    unsubscribe: async () => {
      if (push.kept) return false;
      if (push.held === own) push.held = null;
      return true;
    },
  };
  return own;
}

beforeEach(() => {
  Object.assign(push, { held: null, kept: false, subscribed: 0 });
  const registration = {
    pushManager: {
      getSubscription: async () => push.held,
      subscribe: async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => {
        push.subscribed += 1;
        push.held = subscriptionWith(applicationServerKey);
        return push.held;
      },
    },
  };
  vi.stubGlobal("navigator", {
    ...navigator,
    userAgent: "Android",
    serviceWorker: { register: async () => registration, ready: Promise.resolve(registration) },
  });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "granted" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a subscription is the server's when it was made with the same key, byte for byte", () => {
  assert.equal(madeWith(subscriptionWith(keyBytes), key), true);
  assert.equal(madeWith(subscriptionWith(keyBytes), otherKey), false);
  assert.equal(madeWith(subscriptionWith(keyBytes.slice(0, 64)), key), false);
  assert.equal(madeWith(subscriptionWith(null), key), false);
});

test("one made with another key reads as none, and subscribing replaces it", async () => {
  push.held = subscriptionWith(new Uint8Array(Buffer.from(otherKey, "base64url")));
  assert.ok((await currentSubscription(key)) === null);
  const made = await subscribe(key);
  assert.equal(push.subscribed, 1);
  assert.equal(madeWith(made, key), true);
  assert.equal(await subscribe(key), made);
  assert.equal(push.subscribed, 1);
});

test("an unsubscribe the browser refuses throws, so turning off does not read as done", async () => {
  push.held = subscriptionWith(keyBytes);
  push.kept = true;
  await assert.rejects(unsubscribe());
  push.kept = false;
  await unsubscribe();
  assert.ok(push.held === null);
});
