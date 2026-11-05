// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { GET as getBackup } from "../../app/api/backup/route.ts";
import { GET, POST } from "../../app/api/inbox/route.ts";
import { POST as ACK } from "../../app/api/inbox/ack/route.ts";
import { hashToken, newToken } from "../../backup/server/tokens.ts";
import { createStore, memoryPersistence, type Account, type BackupStore } from "../../backup/server/store.ts";
import { MAX_BODY_BYTES } from "../limits.ts";

let store: BackupStore;
// The signed-in parent's session; null is a caller with no cookie, such as the assistant.
let session: Account | null;
let sessionFailure: Error | null = null;

vi.mock("../../backup/server/index.ts", () => ({ getStore: () => store }));
vi.mock("../../backup/server/session.ts", () => ({
  currentAccount: async () => {
    if (sessionFailure) throw sessionFailure;
    return session;
  },
}));

let account: Account;
let key: string;

// Fixed, so a retry of the same item is the same entry.
const TEN_MINUTES_AGO = new Date(Date.now() - 10 * 60_000).toISOString();
const diaper = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  entry: { id, kind: "diaper", at: TEN_MINUTES_AGO, condition: "wet", ...extra },
});

function post(payload: unknown, headers: Record<string, string> = {}, text = JSON.stringify(payload)): Request {
  return new Request("http://naptap.test/api/inbox", {
    method: "POST",
    body: text,
    headers: { "content-type": "application/json", authorization: `Bearer ${key}`, ...headers },
  });
}

function ack(payload: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://naptap.test/api/inbox/ack", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: {
      host: "naptap.test",
      origin: "http://naptap.test",
      "content-type": "application/json",
      ...headers,
    },
  });
}

beforeEach(async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "1");
  store = createStore(memoryPersistence());
  account = await store.accountForEmail("a@b.co");
  session = null;
  sessionFailure = null;
  key = newToken();
  await store.createInboxKey(account.id, hashToken(key), Date.now());
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("every route is 404 while the inbox flag is off, or the cloud backup flag is", async () => {
  session = account;
  for (const [name, value] of [
    ["NEXT_PUBLIC_ASSISTANT_INBOX", ""],
    ["NEXT_PUBLIC_CLOUD_BACKUP", ""],
  ]) {
    vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "1");
    vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
    vi.stubEnv(name, value);
    assert.equal((await POST(post({ items: [diaper("a")] }))).status, 404, name);
    assert.equal((await GET()).status, 404, name);
    assert.equal((await ACK(ack({ acks: [{ id: "a", status: "applied" }] }))).status, 404, name);
  }
});

test("POST without a key, with a wrong key or a revoked key is 401, and says nothing more", async () => {
  const body = { items: [diaper("a")] };
  const missing = await POST(post(body, { authorization: "" }));
  assert.equal(missing.status, 401);
  assert.deepEqual(await missing.json(), {});
  assert.equal((await POST(post(body, { authorization: "Bearer nope" }))).status, 401);
  assert.equal((await POST(post(body, { authorization: `Basic ${key}` }))).status, 401);
  await store.revokeInboxKey(account.id);
  assert.equal((await POST(post(body))).status, 401);
});

test("a session cookie is not a key: a session POST to /api/inbox is 401", async () => {
  session = account;
  assert.equal((await POST(post({ items: [diaper("a")] }, { authorization: "" }))).status, 401);
});

test("the key is not a session: the copy and the inbox reads answer on the cookie alone", async () => {
  // GET /api/backup takes no request at all: it can only ask who the session cookie is. With a
  // copy stored and no session, the assistant's key gets a 401 and none of the copy.
  await store.putBackup(account.id, 0, "h", "secret log", Date.now());
  const backup = await getBackup();
  assert.equal(backup.status, 401);
  assert.equal(JSON.stringify(await backup.json()).includes("secret log"), false);
  assert.equal((await GET()).status, 401);
  const withKey = { authorization: `Bearer ${key}` };
  assert.equal((await ACK(ack({ acks: [{ id: "a", status: "applied" }] }, withKey))).status, 401);
});

test("a deleted account's key is 401", async () => {
  await store.deleteAccount(account.id);
  assert.equal((await POST(post({ items: [diaper("a")] }))).status, 401);
});

test("POST that is not JSON is 415, too large is 413, malformed is 400", async () => {
  assert.equal((await POST(post({ items: [diaper("a")] }, { "content-type": "text/plain" }))).status, 415);
  const big = { items: [{ ...diaper("a"), heard: "x".repeat(3000) }], pad: "x".repeat(MAX_BODY_BYTES) };
  assert.equal((await POST(post(big))).status, 413);
  assert.equal((await POST(post(null, {}, "not json"))).status, 400);
  assert.equal((await POST(post({ items: [] }))).status, 400);
  assert.equal((await POST(post({ items: [diaper("a", { condition: "x" })] }))).status, 400);
  assert.equal((await POST(post({ items: [diaper("a", { at: "2026-10-24T14:00:00" })] }))).status, 400);
  assert.equal((await POST(post({ items: [diaper("a", { note: "x".repeat(3001) })] }))).status, 400);
  assert.equal((await POST(post({ items: Array.from({ length: 21 }, (_, i) => diaper(`i${i}`)) }))).status, 413);
});

test("a counted body is the bytes, not the characters", async () => {
  const wide = { items: [{ ...diaper("a"), heard: "é".repeat(3000) }], pad: "é".repeat(MAX_BODY_BYTES / 2) };
  assert.equal((await POST(post(wide))).status, 413);
});

test("POST stores, and the same body again is a duplicate with one row", async () => {
  const body = { items: [diaper("a"), diaper("b")] };
  const first = await POST(post(body));
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), {
    items: [
      { id: "a", status: "stored" },
      { id: "b", status: "stored" },
    ],
  });
  const again = await POST(post(body));
  assert.deepEqual(await again.json(), {
    items: [
      { id: "a", status: "duplicate" },
      { id: "b", status: "duplicate" },
    ],
  });
  session = account;
  const pending = (await (await GET()).json()) as { items: { id: string }[] };
  assert.deepEqual(pending.items.map((i) => i.id), ["a", "b"]);
});

test("the same id with a different entry is 409 and stores nothing", async () => {
  await POST(post({ items: [diaper("a")] }));
  const clash = await POST(post({ items: [diaper("n"), diaper("a", { condition: "dirty" })] }));
  assert.equal(clash.status, 409);
  session = account;
  const pending = (await (await GET()).json()) as { items: { id: string }[] };
  assert.deepEqual(pending.items.map((i) => i.id), ["a"]);
});

test("the same body after an ack is a duplicate and does not come back as pending", async () => {
  const body = { items: [diaper("a")] };
  await POST(post(body));
  session = account;
  assert.equal((await ACK(ack({ acks: [{ id: "a", status: "applied" }] }))).status, 200);
  const again = await POST(post(body));
  assert.deepEqual(await again.json(), { items: [{ id: "a", status: "duplicate" }] });
  const pending = (await (await GET()).json()) as { items: unknown[] };
  assert.deepEqual(pending.items, []);
});

test("the 7th POST in an hour is 429 with Retry-After", async () => {
  for (let i = 0; i < 6; i += 1) assert.equal((await POST(post({ items: [diaper(`p${i}`)] }))).status, 200);
  const limited = await POST(post({ items: [diaper("p6")] }));
  assert.equal(limited.status, 429);
  const retryAfter = Number(limited.headers.get("retry-after"));
  assert.ok(retryAfter > 0 && retryAfter <= 3600, String(retryAfter));
  // A retry of a known id is not counted against the limit.
  assert.equal((await POST(post({ items: [diaper("p0")] }))).status, 200);
});

test("the 21st new item in an hour is 429", async () => {
  const batch = (from: number, count: number) =>
    ({ items: Array.from({ length: count }, (_, i) => diaper(`i${from + i}`)) });
  assert.equal((await POST(post(batch(0, 20)))).status, 200);
  assert.equal((await POST(post(batch(20, 1)))).status, 429);
  assert.equal((await POST(post(batch(0, 20)))).status, 200);
});

test("GET needs a session, has no Origin check, and is not cached", async () => {
  assert.equal((await GET()).status, 401);
  session = account;
  await POST(post({ items: [{ ...diaper("a"), heard: "mudou a fralda" }] }));
  // `GET()` takes no request at all: a session GET with no Origin is a 200, not a 403.
  const response = await GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = (await response.json()) as { items: Record<string, unknown>[]; expired: unknown[] };
  assert.deepEqual(body.expired, []);
  assert.equal(body.items[0].id, "a");
  assert.equal(body.items[0].heard, "mudou a fralda");
  assert.equal(typeof body.items[0].batchId, "string");
  assert.equal(typeof body.items[0].createdAt, "string");
});

test("ack is a cookie write: it checks Origin and JSON, like PUT /api/backup", async () => {
  session = account;
  await POST(post({ items: [diaper("a")] }));
  const payload = { acks: [{ id: "a", status: "applied" }] };
  assert.equal((await ACK(ack(payload, { origin: "http://evil.test" }))).status, 403);
  assert.equal((await ACK(ack(payload, { origin: "" }))).status, 403);
  assert.equal((await ACK(ack(payload, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await ACK(ack({ acks: [] }))).status, 400);
  assert.equal((await ACK(ack({ acks: [], expired: [""] }))).status, 400);
  assert.equal((await ACK(ack({ acks: [{ id: "a", status: "applied" }], expired: "a" }))).status, 400);
  assert.equal((await ACK(ack({ acks: [{ id: "a", status: "gone" }] }))).status, 400);
  assert.equal((await ACK(ack({ acks: [{ status: "applied" }] }))).status, 400);
  session = null;
  assert.equal((await ACK(ack(payload))).status, 401);
  session = account;
  const done = await ACK(ack(payload));
  assert.equal(done.status, 200);
  assert.deepEqual(await done.json(), { acked: 1 });
  assert.deepEqual(await (await ACK(ack(payload))).json(), { acked: 0 });
});

test("the phone says which expiry notices it recorded, and only then are they forgotten", async () => {
  session = account;
  const early = Date.now() - 8 * 24 * 60 * 60 * 1000;
  await store.postInbox(account.id, [{ id: "old", entry: { id: "old", kind: "diaper", at: TEN_MINUTES_AGO, condition: "wet", note: "" } }], early);
  const first = (await (await GET()).json()) as { expired: { id: string }[] };
  assert.deepEqual(first.expired.map((e) => e.id), ["old"]);
  // The response is lost: the next read says it again.
  const again = (await (await GET()).json()) as { expired: { id: string }[] };
  assert.deepEqual(again.expired.map((e) => e.id), ["old"]);
  // An ack of only expired ids is a valid request.
  const done = await ACK(ack({ acks: [], expired: ["old"] }));
  assert.equal(done.status, 200);
  const last = (await (await GET()).json()) as { expired: unknown[] };
  assert.deepEqual(last.expired, []);
});

test("a 409 names the id that clashed", async () => {
  await POST(post({ items: [diaper("a")] }));
  const clash = await POST(post({ items: [diaper("n"), diaper("a", { condition: "dirty" })] }));
  assert.deepEqual(await clash.json(), { id: "a" });
});

test("a 429 is not cached", async () => {
  vi.spyOn(store, "postInbox").mockResolvedValue({ ok: false, reason: "rate", retryAfterMs: 1500 });
  const limited = await POST(post({ items: [diaper("a")] }));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "2");
  assert.equal(limited.headers.get("cache-control"), "no-store");
});

test("POST is 413 when the inbox is full, and 401 when the store no longer has the account", async () => {
  vi.spyOn(store, "postInbox").mockResolvedValueOnce({ ok: false, reason: "full" });
  const full = await POST(post({ items: [diaper("a")] }));
  assert.equal(full.status, 413);
  assert.deepEqual(await full.json(), {});
  vi.spyOn(store, "postInbox").mockResolvedValueOnce({ ok: false, reason: "no-account" });
  const gone = await POST(post({ items: [diaper("a")] }));
  assert.equal(gone.status, 401);
  assert.deepEqual(await gone.json(), {});
});

test("an ack over the size cap is 413", async () => {
  session = account;
  const big = { acks: [{ id: "a", status: "applied" }], pad: "x".repeat(MAX_BODY_BYTES) };
  assert.equal((await ACK(ack(big))).status, 413);
});

// A call the route makes that throws is not one of its answers: the route rejects with that same
// error, so Next sends a 500 and `counted` records "error". Each call gets its own case, with
// every call before it succeeding.
const throws = (failure: Error) => (error: unknown) => error === failure;
const unreadable = (request: Request, failure: Error) =>
  Object.assign(request, { text: async () => Promise.reject(failure) });

test("POST rejects with the error accountForInboxKey throws", async () => {
  const failure = new Error("connection lost");
  vi.spyOn(store, "accountForInboxKey").mockRejectedValue(failure);
  await assert.rejects(POST(post({ items: [diaper("a")] })), throws(failure));
});

test("POST rejects with the error reading the body throws", async () => {
  const failure = new Error("client went away");
  await assert.rejects(POST(unreadable(post({ items: [diaper("a")] }), failure)), throws(failure));
});

test("POST rejects with the error postInbox throws", async () => {
  const failure = new Error("connection lost");
  vi.spyOn(store, "postInbox").mockRejectedValue(failure);
  await assert.rejects(POST(post({ items: [diaper("a")] })), throws(failure));
});

test("GET rejects with the error currentAccount throws", async () => {
  const failure = new Error("session store down");
  sessionFailure = failure;
  await assert.rejects(GET(), throws(failure));
});

test("GET rejects with the error listInbox throws", async () => {
  const failure = new Error("connection lost");
  session = account;
  vi.spyOn(store, "listInbox").mockRejectedValue(failure);
  await assert.rejects(GET(), throws(failure));
});

test("ack rejects with the error currentAccount throws", async () => {
  const failure = new Error("session store down");
  sessionFailure = failure;
  await assert.rejects(ACK(ack({ acks: [{ id: "a", status: "applied" }] })), throws(failure));
});

test("ack rejects with the error reading the body throws", async () => {
  const failure = new Error("client went away");
  session = account;
  await assert.rejects(ACK(unreadable(ack({ acks: [{ id: "a", status: "applied" }] }), failure)), throws(failure));
});

test("ack rejects with the error ackInbox throws", async () => {
  const failure = new Error("connection lost");
  session = account;
  vi.spyOn(store, "ackInbox").mockRejectedValue(failure);
  await assert.rejects(ACK(ack({ acks: [{ id: "a", status: "applied" }] })), throws(failure));
});
