// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { createStore, memoryPersistence, type BackupStore } from "../backup/server/store.ts";
import { hashToken } from "../backup/server/tokens.ts";
import { createAssistantKeyAction, revokeAssistantKeyAction } from "./actions.ts";

let store: BackupStore;
let signedInAs: string | null = null;

vi.mock("../backup/server/index.ts", () => ({ getStore: () => store }));
vi.mock("../backup/server/session.ts", () => ({
  currentAccount: async () => (signedInAs ? { id: signedInAs, email: "a@b.co" } : null),
}));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "1");
  store = createStore(memoryPersistence());
  signedInAs = null;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("a signed-in parent gets a key once, and the server keeps only its hash", async () => {
  const account = await store.accountForEmail("a@b.co");
  signedInAs = account.id;
  const result = await createAssistantKeyAction();
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.match(result.key, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(await store.accountForInboxKey(hashToken(result.key)), account);
  assert.equal(JSON.stringify(await store.inboxKeyCreatedAt(account.id)).includes(result.key), false);
});

test("a new key revokes the old one", async () => {
  const account = await store.accountForEmail("a@b.co");
  signedInAs = account.id;
  const first = await createAssistantKeyAction();
  const second = await createAssistantKeyAction();
  assert.ok(first.ok && second.ok);
  if (!first.ok || !second.ok) return;
  assert.notEqual(first.key, second.key);
  assert.ok(await store.accountForInboxKey(hashToken(first.key)) === null);
  assert.deepEqual(await store.accountForInboxKey(hashToken(second.key)), account);
});

test("revoking removes the key", async () => {
  const account = await store.accountForEmail("a@b.co");
  signedInAs = account.id;
  const made = await createAssistantKeyAction();
  assert.deepEqual(await revokeAssistantKeyAction(), { ok: true });
  assert.ok(made.ok);
  if (made.ok) assert.ok(await store.accountForInboxKey(hashToken(made.key)) === null);
  assert.ok(await store.inboxKeyCreatedAt(account.id) === null);
});

test("without a session, or with a flag off, nothing is made or revoked", async () => {
  const account = await store.accountForEmail("a@b.co");
  assert.deepEqual(await createAssistantKeyAction(), { ok: false });
  signedInAs = account.id;
  await store.createInboxKey(account.id, "kept", Date.now());
  signedInAs = null;
  assert.deepEqual(await revokeAssistantKeyAction(), { ok: false });
  assert.ok((await store.inboxKeyCreatedAt(account.id)) !== null);

  signedInAs = account.id;
  for (const name of ["NEXT_PUBLIC_ASSISTANT_INBOX", "NEXT_PUBLIC_CLOUD_BACKUP"]) {
    vi.stubEnv(name, "");
    assert.deepEqual(await createAssistantKeyAction(), { ok: false }, name);
    assert.deepEqual(await revokeAssistantKeyAction(), { ok: false }, name);
    vi.stubEnv(name, "1");
  }
  assert.equal((await store.accountForInboxKey("kept"))?.id, account.id);
});

test("deleting the account removes the key", async () => {
  const account = await store.accountForEmail("a@b.co");
  signedInAs = account.id;
  const made = await createAssistantKeyAction();
  await store.deleteAccount(account.id);
  assert.ok(made.ok);
  if (made.ok) assert.ok(await store.accountForInboxKey(hashToken(made.key)) === null);
});
