// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { servicesOver } from "../backup/server/services.ts";
import { sessionRoute } from "../backup/server/session-api.ts";
import { createStore, memoryPersistence, type Account, type BackupStore } from "../backup/server/store.ts";

let store: BackupStore;
let account: Account | null;
let sessionFailure: Error | null = null;

const GET = sessionRoute(
  servicesOver(
    () => store,
    async () => {
      if (sessionFailure) throw sessionFailure;
      return account;
    },
  ),
);

beforeEach(async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "1");
  store = createStore(memoryPersistence());
  account = await store.accountForEmail("a@b.co");
  sessionFailure = null;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("signed out stays exactly { signedIn: false }", async () => {
  account = null;
  assert.deepEqual(await (await GET()).json(), { signedIn: false });
});

test("the session says whether an assistant key exists, never the key", async () => {
  assert.ok(account);
  const none = (await (await GET()).json()) as Record<string, unknown>;
  assert.ok(none.assistantKey === null);
  await store.createInboxKey(account.id, "secret-hash", Date.parse("2026-10-24T14:00:00Z"));
  const made = (await (await GET()).json()) as Record<string, unknown>;
  assert.deepEqual(made.assistantKey, { createdAt: "2026-10-24T14:00:00.000Z" });
  assert.equal(JSON.stringify(made).includes("secret-hash"), false);
});

test("with the inbox flag off the session has no assistantKey field", async () => {
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "");
  const body = (await (await GET()).json()) as Record<string, unknown>;
  assert.equal("assistantKey" in body, false);
  assert.equal(body.signedIn, true);
});

test("with the cloud flag off the route is a 404", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.equal((await GET()).status, 404);
});

test("signed in names the account, and no answer is cached", async () => {
  assert.ok(account);
  const response = await GET();
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = (await response.json()) as Record<string, unknown>;
  assert.equal(body.accountId, account.id);
  assert.equal(body.email, "a@b.co");
  account = null;
  assert.equal((await GET()).headers.get("cache-control"), "no-store");
});

// A call the route makes that throws is not an answer: the route rejects with that same error.
test("GET rejects with the error currentAccount throws", async () => {
  const failure = new Error("session store down");
  sessionFailure = failure;
  await assert.rejects(GET(), (error) => error === failure);
});

test("GET rejects with the error inboxKeyCreatedAt throws", async () => {
  const failure = new Error("connection lost");
  vi.spyOn(store, "inboxKeyCreatedAt").mockRejectedValue(failure);
  await assert.rejects(GET(), (error) => error === failure);
});
