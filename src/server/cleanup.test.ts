import assert from "node:assert/strict";
import { Layer } from "effect";
import { afterEach, beforeEach, test, vi } from "vitest";
import { cleanupRoute } from "./cleanup.ts";
import { Store } from "./services.ts";
import { createStore, memoryPersistence, type ServerStore } from "./store.ts";
import { hashSignInCode } from "./tokens.ts";

let store: ServerStore;

const GET = cleanupRoute(Layer.sync(Store, () => store));

beforeEach(() => {
  store = createStore(memoryPersistence());
  // A Tuesday with nothing counted: the report step stays quiet.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.parse("2026-11-03T04:17:00Z"));
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CRON_SECRET", "s3cret");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function request(headers: Record<string, string> = {}): Request {
  return new Request("http://naptap.test/api/cron/cleanup", { headers });
}

test("with the cloud flag off the route is a 404, whatever the bearer", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  const account = await store.accountForEmail("a@b.co");
  await store.saveSignInCode(account.id, hashSignInCode(account.id, "123456"), 1);
  assert.equal((await GET(request({ authorization: "Bearer s3cret" }))).status, 404);
  assert.equal((await GET(request())).status, 404);
  assert.equal(
    (await store.consumeLoginCode("a@b.co", "123456", 0, 5, 300_000, { tokenHash: "s-off", expiresAt: 10_000 })).kind,
    "ok",
  );
});

test("a bearer of another length, or one that differs in one character, is 401", async () => {
  assert.equal((await GET(request({ authorization: "Bearer s3cre" }))).status, 401);
  assert.equal((await GET(request({ authorization: "Bearer s3crex" }))).status, 401);
  assert.equal((await GET(request({ authorization: "s3cret" }))).status, 401);
});

test("production without a matching bearer is 401 and does not clean", async () => {
  const account = await store.accountForEmail("a@b.co");
  await store.saveSignInCode(account.id, hashSignInCode(account.id, "123456"), 1);
  assert.equal((await GET(request())).status, 401);
  assert.equal((await GET(request({ authorization: "Bearer nope" }))).status, 401);
  vi.stubEnv("CRON_SECRET", "");
  assert.equal((await GET(request())).status, 401);
  assert.equal(
    (await store.consumeLoginCode("a@b.co", "123456", 0, 5, 300_000, { tokenHash: "s-401", expiresAt: 10_000 })).kind,
    "ok",
  );
});

test("a matching bearer runs cleanup and returns counts", async () => {
  const account = await store.accountForEmail("a@b.co");
  await store.saveSignInCode(account.id, hashSignInCode(account.id, "123456"), 1);
  await store.createSession(account.id, "s", 1);
  const response = await GET(request({ authorization: "Bearer s3cret" }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    tokens: 1,
    sessions: 1,
    inboxItems: 0,
    tombstones: 0,
    linkRequests: 0,
    expiredNotices: 0,
    accounts: 0,
    report: "quiet",
  });
  assert.equal(
    (await store.consumeLoginCode("a@b.co", "123456", 0, 5, 300_000, { tokenHash: "s-clean", expiresAt: 10_000 })).kind,
    "invalid",
  );
  assert.ok((await store.accountForSession("s", 0)) === null);
});

test("development without a secret still runs, so a local curl can sweep", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("CRON_SECRET", "");
  const account = await store.accountForEmail("a@b.co");
  await store.saveSignInCode(account.id, hashSignInCode(account.id, "123456"), 1);
  const response = await GET(request());
  assert.equal(response.status, 200);
  assert.equal(
    (await store.consumeLoginCode("a@b.co", "123456", 0, 5, 300_000, { tokenHash: "s-dev", expiresAt: 10_000 })).kind,
    "invalid",
  );
});

test("the report goes before the sweep, and a sweep that throws is counted for tomorrow's report", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  await store.countOutcome("2026-11-02", "backup.put", "500");
  store.cleanupExpired = async () => {
    throw new Error("database gone");
  };
  await assert.rejects(GET(request({ authorization: "Bearer s3cret" })), /database gone/);
  // Production with no Resend settings: the report was composed and not sent.
  assert.match(String(vi.mocked(console.warn).mock.calls[0][0]), /report was not sent/);
  assert.deepEqual(await store.outcomeCounts("2026-11-03", "2026-11-03"), [
    { day: "2026-11-03", name: "cron.cleanup", outcome: "error", count: 1 },
  ]);
});

test("the counts are not cached", async () => {
  const response = await GET(request({ authorization: "Bearer s3cret" }));
  assert.equal(response.headers.get("cache-control"), "no-store");
});
