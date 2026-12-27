// @vitest-environment happy-dom
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test, vi } from "vitest";
import { currentSubscription, madeWith, PUSH_ANSWER_MS, PushSilence, subscribe, unsubscribe } from "./browser.ts";

// A VAPID public key is 65 bytes, 87 base64url characters: one `=` short of a multiple of four.
const keyBytes = new Uint8Array(randomBytes(65));
const key = Buffer.from(keyBytes).toString("base64url");
const otherKey = Buffer.from(randomBytes(65)).toString("base64url");

type FakeSubscription = {
  options: { applicationServerKey: ArrayBuffer | null; userVisibleOnly: boolean };
  unsubscribe: () => Promise<boolean>;
};

/** The calls the push service is not answering yet. */
type Gates = { get?: Promise<void>; subscribe?: Promise<void>; unsubscribe?: Promise<void> };

const push = vi.hoisted(() => ({ held: null as FakeSubscription | null, kept: false, subscribed: 0, ended: 0, gates: {} as Gates }));

function subscriptionWith(bytes: Uint8Array | null): FakeSubscription {
  const own: FakeSubscription = {
    options: { applicationServerKey: bytes ? (bytes.slice().buffer as ArrayBuffer) : null, userVisibleOnly: true },
    unsubscribe: async () => {
      await push.gates.unsubscribe;
      push.ended += 1;
      if (push.kept) return false;
      if (push.held === own) push.held = null;
      return true;
    },
  };
  return own;
}

beforeEach(() => {
  Object.assign(push, { held: null, kept: false, subscribed: 0, ended: 0, gates: {} });
  const registration = {
    pushManager: {
      getSubscription: async () => {
        await push.gates.get;
        return push.held;
      },
      subscribe: async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => {
        await push.gates.subscribe;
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
  vi.useRealTimers();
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

function gate() {
  let open = () => {};
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

const own = () => subscriptionWith(keyBytes);
const silences: [string, keyof Gates, () => FakeSubscription | null, () => Promise<unknown>][] = [
  ["reading the subscription", "get", own, () => currentSubscription(key)],
  ["subscribing, at the read", "get", () => null, () => subscribe(key)],
  ["subscribing, at the subscribe", "subscribe", () => null, () => subscribe(key)],
  ["unsubscribing, at the read", "get", own, () => unsubscribe()],
  ["unsubscribing, at the unsubscribe", "unsubscribe", own, () => unsubscribe()],
];

test.each(silences)("a push service silent while %s fails at the limit, not before", async (_, call, held, ask) => {
  vi.useFakeTimers();
  push.held = held();
  push.gates[call] = new Promise(() => {});
  const outcomes: unknown[] = [];
  void ask().then(
    () => outcomes.push("done"),
    (error: unknown) => outcomes.push(error),
  );
  await vi.advanceTimersByTimeAsync(PUSH_ANSWER_MS - 1);
  assert.equal(outcomes.length, 0);
  await vi.advanceTimersByTimeAsync(1);
  assert.ok(outcomes[0] instanceof PushSilence);
});

test("a subscribe or unsubscribe that ran out of time changes nothing when the browser wakes up", async () => {
  vi.useFakeTimers();
  const others = () => subscriptionWith(new Uint8Array(Buffer.from(otherKey, "base64url")));
  for (const [held, ask] of [
    [null, () => subscribe(key)],
    [others(), () => subscribe(key)],
    [own(), () => unsubscribe()],
  ] as const) {
    push.held = held;
    const { promise, open } = gate();
    push.gates.get = promise;
    const failure = ask().then(
      () => null,
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(PUSH_ANSWER_MS);
    const silence = await failure;
    assert.ok(silence instanceof PushSilence);
    open();
    await silence.late.catch(() => {});
    assert.equal(push.subscribed, 0);
    assert.equal(push.ended, 0);
    assert.equal(push.held, held);
  }
  // Replacing one made with another key: silent while that one ends, so no new one is made after.
  push.held = others();
  push.gates = {};
  const { promise, open } = gate();
  push.gates.unsubscribe = promise;
  const failure = subscribe(key).then(
    () => null,
    (error: unknown) => error,
  );
  await vi.advanceTimersByTimeAsync(PUSH_ANSWER_MS);
  const silence = await failure;
  assert.ok(silence instanceof PushSilence);
  open();
  await silence.late.catch(() => {});
  assert.equal(push.ended, 1);
  assert.equal(push.subscribed, 0);
});

test("a push service that answers leaves no timer behind", async () => {
  vi.useFakeTimers();
  await subscribe(key);
  await currentSubscription(key);
  await unsubscribe();
  assert.equal(vi.getTimerCount(), 0);
});
