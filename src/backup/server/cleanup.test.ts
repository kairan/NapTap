// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { GET } from "../../app/api/cron/cleanup/route.ts";
import { createStore, memoryPersistence, type BackupStore } from "./store.ts";

let store: BackupStore;

vi.mock("./index.ts", () => ({ getStore: () => store }));

beforeEach(() => {
  store = createStore(memoryPersistence());
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CRON_SECRET", "s3cret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function request(headers: Record<string, string> = {}): Request {
  return new Request("http://naptap.test/api/cron/cleanup", { headers });
}

test("with the cloud flag off the route is a 404, whatever the bearer", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  const account = await store.accountForEmail("a@b.co");
  await store.saveLoginToken(account.id, "t", 1);
  assert.equal((await GET(request({ authorization: "Bearer s3cret" }))).status, 404);
  assert.equal((await GET(request())).status, 404);
  assert.ok((await store.consumeLoginToken("t", 0)) !== null);
});

test("a bearer of another length, or one that differs in one character, is 401", async () => {
  assert.equal((await GET(request({ authorization: "Bearer s3cre" }))).status, 401);
  assert.equal((await GET(request({ authorization: "Bearer s3crex" }))).status, 401);
  assert.equal((await GET(request({ authorization: "s3cret" }))).status, 401);
});

test("production without a matching bearer is 401 and does not clean", async () => {
  const account = await store.accountForEmail("a@b.co");
  await store.saveLoginToken(account.id, "t", 1);
  assert.equal((await GET(request())).status, 401);
  assert.equal((await GET(request({ authorization: "Bearer nope" }))).status, 401);
  vi.stubEnv("CRON_SECRET", "");
  assert.equal((await GET(request())).status, 401);
  assert.ok((await store.consumeLoginToken("t", 0)) !== null);
});

test("a matching bearer runs cleanup and returns counts", async () => {
  const account = await store.accountForEmail("a@b.co");
  await store.saveLoginToken(account.id, "t", 1);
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
  });
  assert.ok((await store.consumeLoginToken("t", 0)) === null);
  assert.ok((await store.accountForSession("s", 0)) === null);
});

test("development without a secret still runs, so a local curl can sweep", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("CRON_SECRET", "");
  const account = await store.accountForEmail("a@b.co");
  await store.saveLoginToken(account.id, "t", 1);
  const response = await GET(request());
  assert.equal(response.status, 200);
  assert.ok((await store.consumeLoginToken("t", 0)) === null);
});
