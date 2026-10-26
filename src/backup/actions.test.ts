// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { deleteAccountAction, requestSignInLink } from "./actions.ts";
import { hashToken } from "./server/tokens.ts";
import { createStore, memoryPersistence, type BackupStore } from "./server/store.ts";

let store: BackupStore;
let canSend = true;
const sent: { email: string; link: string }[] = [];

vi.mock("./server/index.ts", () => ({ getStore: () => store }));
vi.mock("./server/mailer.ts", () => ({
  getMailer: () => ({
    sendSignInLink: async (email: string, link: string) => {
      if (!canSend) return false;
      sent.push({ email, link });
      return true;
    },
  }),
}));
let signedInAs: string | null = null;
let sessionEnded = false;

vi.mock("./server/session.ts", () => ({
  currentAccount: async () => (signedInAs ? { id: signedInAs, email: "a@b.co", createdAt: "" } : null),
  endSession: async () => {
    sessionEnded = true;
  },
  publicOrigin: async () => "http://naptap.test",
}));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  store = createStore(memoryPersistence());
  sent.length = 0;
  canSend = true;
  signedInAs = null;
  sessionEnded = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("a valid email gets a link whose token opens the account", async () => {
  assert.deepEqual(await requestSignInLink("  A@B.co "), { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].email, "a@b.co");
  const token = new URL(sent[0].link).searchParams.get("token") ?? "";
  assert.equal(new URL(sent[0].link).pathname, "/api/auth/verify");
  const account = await store.consumeLoginToken(hashToken(token), Date.now());
  assert.equal(account?.email, "a@b.co");
});

test("an invalid email, or a disabled flag, sends nothing", async () => {
  assert.deepEqual(await requestSignInLink("nope"), { ok: false, error: "invalid-email" });
  // Text Postgres cannot store is an invalid address, not a 500 on one store.
  assert.deepEqual(await requestSignInLink("a\u0000b@c.co"), { ok: false, error: "invalid-email" });
  assert.deepEqual(await requestSignInLink("a\ud800@c.co"), { ok: false, error: "invalid-email" });
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: false, error: "disabled" });
  assert.equal(sent.length, 0);
});

test("a second request within the window answers the same but sends nothing", async () => {
  await requestSignInLink("a@b.co");
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: true });
  assert.equal(sent.length, 1);
});

test("with no email sender the answer says so instead of claiming a link was sent", async () => {
  canSend = false;
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
});

test("deleting the account removes it and its copy, and ends the session", async () => {
  const account = await store.accountForEmail("a@b.co");
  await store.putBackup(account.id, 0, "h", "{}", Date.now());
  signedInAs = account.id;
  assert.deepEqual(await deleteAccountAction(), { ok: true });
  assert.ok((await store.getBackup(account.id)) === null);
  assert.equal(sessionEnded, true);
});

test("deleting without a session deletes nothing and is not an error; the flag must be on", async () => {
  const account = await store.accountForEmail("a@b.co");
  await store.putBackup(account.id, 0, "h", "{}", Date.now());
  assert.deepEqual(await deleteAccountAction(), { ok: true });
  assert.ok((await store.getBackup(account.id)) !== null);
  signedInAs = account.id;
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.deepEqual(await deleteAccountAction(), { ok: false });
  assert.ok((await store.getBackup(account.id)) !== null);
});
