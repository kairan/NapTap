import assert from "node:assert/strict";
import { Layer } from "effect";
import { afterEach, beforeEach, test, vi } from "vitest";
import { Store } from "../../server/services.ts";
import { createStore, memoryPersistence, type ServerStore } from "../../server/store.ts";
import { hashToken, newToken } from "../../server/tokens.ts";
import { MAX_BODY_BYTES } from "../limits.ts";
import type { PushResult, SendPush, Vapid } from "./push.ts";
import type { PushTarget } from "./reminder-store.ts";
import { reminderRoutes } from "./reminders-api.ts";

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

const dueSoon = () => ({ at: Date.now() - 60_000, title: "Remédio", body: "Lembrete das 20:00.", tag: "daily:medicine:20:00" });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
  vi.stubEnv("CRON_SECRET", "s3cret");
  store = createStore(memoryPersistence());
  vapid = { publicKey: "pub", privateKey: "priv", subject: "mailto:ops@naptap.test" };
  pushes = [];
  pushAnswer = "sent";
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("a phone sends its list, and the sender pushes what is due with the payload the worker reads", async () => {
  const put = await routes.PUT(request("PUT", { push: subscription, notifications: [dueSoon()] }));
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
  await routes.PUT(request("PUT", { push: subscription, notifications: [dueSoon()] }));
  const [due] = await store.claimDueReminders(Date.now(), 3_600_000);
  assert.equal(due.device, hashToken(secret));
  assert.notEqual(due.device, secret);
});

test("a subscription the push service says is gone removes the device", async () => {
  await routes.PUT(request("PUT", { push: subscription, notifications: [dueSoon(), { ...dueSoon(), tag: "x" }] }));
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
  assert.deepEqual(await store.claimDueReminders(Date.now(), 3_600_000), []);
});

test("past the device cap a new phone hears 503 full", async () => {
  const many = createStore(memoryPersistence());
  store = { ...many, putReminders: (device, p, list, now) => many.putReminders(device, p, list, now, 0) };
  const answer = await routes.PUT(request("PUT", { push: subscription, notifications: [] }));
  assert.equal(answer.status, 503);
  assert.deepEqual(await answer.json(), { reason: "full" });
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
