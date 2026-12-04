import assert from "node:assert/strict";
import { Layer } from "effect";
import { afterEach, beforeEach, test, vi } from "vitest";
import { OUTCOME_DAYS_KEPT, dayOf } from "@/alerts/outcomes";
import { Store } from "../../server/services.ts";
import { createStore, memoryPersistence, type ServerStore } from "../../server/store.ts";
import { hashToken, newToken } from "../../server/tokens.ts";
import { LATE_MS, MAX_BODY_BYTES, NEW_DEVICES_PER_NETWORK, SEND_BATCH } from "../limits.ts";
import type { PushResult, SendPush, Vapid } from "./push.ts";
import type { PushTarget } from "./reminder-store.ts";
import { pushDue, reminderRoutes } from "./reminders-api.ts";

let store: ServerStore;
let vapid: Vapid | null;
let pushes: { push: PushTarget; payload: string }[];
let pushAnswer: PushResult;

const sendPush: SendPush = async (push, payload) => {
  pushes.push({ push, payload });
  return pushAnswer;
};
const routes = reminderRoutes(Layer.sync(Store, () => store), () => vapid, sendPush);

const secret = newToken();
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc",
  keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQ", auth: "tBHItJI5svbpez7KI4CCXg" },
};
const push = { endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth };

function request(method: string, payload?: unknown, headers: Record<string, string> = {}, text?: string): Request {
  return new Request("http://naptap.test/api/reminders", {
    method,
    body: payload === undefined && text === undefined ? undefined : (text ?? JSON.stringify(payload)),
    headers: {
      host: "naptap.test",
      origin: "http://naptap.test",
      "content-type": "application/json",
      authorization: `Bearer ${secret}`,
      ...headers,
    },
  });
}

function cron(headers: Record<string, string> = {}): Request {
  return new Request("http://naptap.test/api/cron/reminders", { headers });
}

/**
 * PUT as the phone did two minutes ago, when what is due now was still to come: a list that
 * arrives after its time is stored as sent (ADR 0012).
 */
async function putBefore(notifications: unknown[]) {
  const now = Date.now();
  vi.setSystemTime(now - 120_000);
  try {
    return await routes.PUT(request("PUT", { push: subscription, notifications }));
  } finally {
    vi.setSystemTime(now);
  }
}

const dueSoon = () => ({ at: Date.now() - 60_000, title: "Remédio", body: "Lembrete das 20:00.", tag: "daily:medicine:20:00" });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.parse("2026-12-04T20:03:00.000Z"));
  vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
  vi.stubEnv("CRON_SECRET", "s3cret");
  store = createStore(memoryPersistence());
  vapid = { publicKey: "pub", privateKey: "priv", subject: "mailto:ops@naptap.test" };
  pushes = [];
  pushAnswer = "sent";
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test("a phone sends its list, and the sender pushes what is due with the payload the worker reads", async () => {
  const put = await putBefore([dueSoon()]);
  assert.equal(put.status, 200);
  const sent = await routes.SEND(cron({ authorization: "Bearer s3cret" }));
  assert.equal(sent.status, 200);
  assert.deepEqual(await sent.json(), { sent: 1, gone: 0, failed: 0, pruned: { devices: 0, notifications: 0 } });
  assert.equal(pushes.length, 1);
  assert.deepEqual(pushes[0].push, push);
  const { at, ...payload } = JSON.parse(pushes[0].payload) as Record<string, unknown>;
  assert.equal(typeof at, "number");
  assert.deepEqual(payload, { title: "Remédio", body: "Lembrete das 20:00.", tag: "daily:medicine:20:00" });
  // Sent once.
  await routes.SEND(cron({ authorization: "Bearer s3cret" }));
  assert.equal(pushes.length, 1);
});

test("the store keys the device by the hash of its secret, never the secret", async () => {
  await putBefore([dueSoon()]);
  const [due] = await store.claimDueReminders(Date.now(), 3_600_000, 1_000);
  assert.equal(due.device, hashToken(secret));
  assert.notEqual(due.device, secret);
});

test("a subscription the push service says is gone removes the device", async () => {
  await putBefore([dueSoon(), { ...dueSoon(), tag: "x" }]);
  pushAnswer = "gone";
  const sent = await routes.SEND(cron({ authorization: "Bearer s3cret" }));
  assert.equal(((await sent.json()) as { gone: number }).gone, 2);
  assert.equal(await store.putReminders("other", push, [], Date.now(), 1), "ok");
});

test("PUT refuses a request it cannot trust or read", async () => {
  const good = { push: subscription, notifications: [] };
  assert.equal((await routes.PUT(request("PUT", good, { origin: "https://evil.example" }))).status, 403);
  assert.equal((await routes.PUT(request("PUT", good, { authorization: "" }))).status, 401);
  assert.equal((await routes.PUT(request("PUT", good, { authorization: "Bearer short" }))).status, 401);
  assert.equal((await routes.PUT(request("PUT", good, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await routes.PUT(request("PUT", undefined, {}, "x".repeat(MAX_BODY_BYTES + 1)))).status, 413);
  assert.equal((await routes.PUT(request("PUT", { ...good, push: { ...subscription, endpoint: "https://10.0.0.1/x" } }))).status, 400);
});

test("with no VAPID keys PUT is unavailable and the sender sends nothing, but DELETE still works", async () => {
  await routes.PUT(request("PUT", { push: subscription, notifications: [dueSoon()] }));
  vapid = null;
  assert.equal((await routes.PUT(request("PUT", { push: subscription, notifications: [] }))).status, 503);
  assert.equal((await routes.SEND(cron({ authorization: "Bearer s3cret" }))).status, 503);
  assert.equal(pushes.length, 0);
  assert.equal((await routes.DELETE(request("DELETE"))).status, 200);
  assert.deepEqual(await store.claimDueReminders(Date.now(), 3_600_000, 1_000), []);
});

test("past the device cap a new phone hears 503 full", async () => {
  const many = createStore(memoryPersistence());
  store = { ...many, putReminders: (device, p, list, now) => many.putReminders(device, p, list, now, 0) };
  const answer = await routes.PUT(request("PUT", { push: subscription, notifications: [] }));
  assert.equal(answer.status, 503);
  assert.deepEqual(await answer.json(), { reason: "full" });
});

test("one network starts only so many phones a day, and hears 429 busy past that", async () => {
  const from = { "x-real-ip": "203.0.113.5" };
  const phone = () => ({ ...from, authorization: `Bearer ${newToken()}` });
  const listFor = (i: number) => ({ push: { ...subscription, endpoint: `${subscription.endpoint}-${i}` }, notifications: [] });
  for (let i = 0; i < NEW_DEVICES_PER_NETWORK; i += 1) {
    assert.equal((await routes.PUT(request("PUT", listFor(i), phone()))).status, 200);
  }
  const refused = await routes.PUT(request("PUT", listFor(99), phone()));
  assert.equal(refused.status, 429);
  assert.deepEqual(await refused.json(), { reason: "busy" });
  assert.equal((await routes.PUT(request("PUT", listFor(99), { ...phone(), "x-real-ip": "198.51.100.7" }))).status, 200);
});

test("the sender wants the cron secret", async () => {
  assert.equal((await routes.SEND(cron())).status, 401);
  assert.equal((await routes.SEND(cron({ authorization: "Bearer wrong!" }))).status, 401);
});

test("with the flag off every route is a 404", async () => {
  vi.stubEnv("NEXT_PUBLIC_REMINDERS", "");
  assert.equal((await routes.PUT(request("PUT", {}))).status, 404);
  assert.equal((await routes.DELETE(request("DELETE"))).status, 404);
  assert.equal((await routes.SEND(cron({ authorization: "Bearer s3cret" }))).status, 404);
});

const due = (count: number) => Array.from({ length: count }, (_, i) => ({ ...dueSoon(), tag: `t${i}` }));

test("a run pushes everything due, a batch at a time", async () => {
  await store.putReminders("dev", push, due(SEND_BATCH * 2 + 3), Date.now() - 120_000, 10);
  const sent = await routes.SEND(cron({ authorization: "Bearer s3cret" }));
  assert.equal(((await sent.json()) as { sent: number }).sent, SEND_BATCH * 2 + 3);
  assert.equal(pushes.length, SEND_BATCH * 2 + 3);
});

test("a run out of time claims nothing more, and what it left is sent by the next", async () => {
  await store.putReminders("dev", push, due(SEND_BATCH + 5), Date.now() - 120_000, 10);
  let batches = 0;
  const keys = vapid!;
  const first = await pushDue(store, keys, sendPush, Date.now(), () => batches++ >= 1);
  assert.equal(first.sent, SEND_BATCH);
  assert.equal((await store.claimDueReminders(Date.now(), LATE_MS, 1_000)).length, 5);
});

test("the prune runs even when the keys are missing, and drops the old outcome counts too", async () => {
  await store.putReminders("dev", push, [{ ...dueSoon(), at: Date.now() - 2 * 24 * 3_600_000 }], Date.now(), 10);
  const old = dayOf(Date.now() - (OUTCOME_DAYS_KEPT + 1) * 24 * 3_600_000);
  await store.countOutcome(old, "cron.reminders", "push-failed");
  vapid = null;
  assert.equal((await routes.SEND(cron({ authorization: "Bearer s3cret" }))).status, 503);
  assert.deepEqual(await store.pruneReminders(Date.now()), { devices: 0, notifications: 0 });
  assert.deepEqual(await store.outcomeCounts(old, old), []);
});

test("a prune that fails is counted, and the run still sends what is due", async () => {
  await putBefore([dueSoon()]);
  const real = store;
  store = { ...real, pruneReminders: () => Promise.reject(new Error("deadlock")) };
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const sent = await routes.SEND(cron({ authorization: "Bearer s3cret" }));
    assert.equal(sent.status, 200);
    assert.deepEqual(await sent.json(), { sent: 1, gone: 0, failed: 0, pruned: null });
  } finally {
    errors.mockRestore();
  }
  const today = dayOf(Date.now());
  assert.deepEqual(
    (await real.outcomeCounts(today, today)).filter((row) => row.outcome === "prune-failed").map((row) => row.count),
    [1],
  );
});

test("in production with no cron secret the sender is a 503, which the daily report counts", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CRON_SECRET", "");
  const answer = await routes.SEND(cron());
  assert.equal(answer.status, 503);
  assert.deepEqual(await answer.json(), { reason: "no-secret" });
});
