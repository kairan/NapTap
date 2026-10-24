// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { GET } from "../app/api/session/route.ts";
import { createStore, memoryPersistence, type Account, type BackupStore } from "../backup/server/store.ts";

let store: BackupStore;
let account: Account | null;

vi.mock("../backup/server/index.ts", () => ({ getStore: () => store }));
vi.mock("../backup/server/session.ts", () => ({ currentAccount: async () => account }));

beforeEach(async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "1");
  store = createStore(memoryPersistence());
  account = await store.accountForEmail("a@b.co");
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
