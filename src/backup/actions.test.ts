// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { deleteAccountAction, requestSignInLink } from "./actions.ts";
import { hashToken } from "./server/tokens.ts";
import { createStore, memoryPersistence, type BackupStore } from "./server/store.ts";

let store: BackupStore;
let canSend = true;
let throwOnSend = false;
let origin: string | null = "http://naptap.test";
let lastLink = "";
const sent: { email: string; link: string }[] = [];

vi.mock("./server/index.ts", () => ({ getStore: () => store }));
vi.mock("./server/mailer.ts", () => ({
  getMailer: () => ({
    sendSignInLink: async (email: string, link: string) => {
      lastLink = link;
      if (throwOnSend) throw new Error("mailer down");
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
  publicOrigin: async () => origin,
}));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  store = createStore(memoryPersistence());
  sent.length = 0;
  canSend = true;
  throwOnSend = false;
  origin = "http://naptap.test";
  lastLink = "";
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

test("a failed send frees the address, so the retry the screen asks for sends again", async () => {
  canSend = false;
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
  canSend = true;
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: true });
  assert.equal(sent.length, 1);
  // The window is back in force once a link has really gone out.
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: true });
  assert.equal(sent.length, 1);
});

test("the token of a link that was never sent does not work", async () => {
  canSend = false;
  await requestSignInLink("a@b.co");
  assert.ok(lastLink !== "");
  const token = new URL(lastLink).searchParams.get("token") ?? "";
  assert.ok((await store.consumeLoginToken(hashToken(token), Date.now())) === null);
});

test("a database failure after the claim frees the address too", async () => {
  const failing = vi.spyOn(store, "saveLoginToken").mockRejectedValueOnce(new Error("database down"));
  await assert.rejects(requestSignInLink("a@b.co"), /database down/);
  failing.mockRestore();
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: true });
  assert.equal(sent.length, 1);
});

test("a failure while freeing the address does not hide the error that caused it", async () => {
  vi.spyOn(store, "accountForEmail").mockRejectedValueOnce(new Error("database down"));
  vi.spyOn(store, "releaseLinkRequest").mockRejectedValueOnce(new Error("also down"));
  await assert.rejects(requestSignInLink("a@b.co"), /database down/);
});

test("in production without NAPTAP_PUBLIC_URL nothing is sent, claimed or stored", async () => {
  origin = null;
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
  assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("NAPTAP_PUBLIC_URL")));
  assert.equal(await store.claimLinkRequest("a@b.co", Date.now(), 30_000), true);
  warn.mockRestore();
});

test("a mailer that throws also frees the address, and the error still reaches the caller", async () => {
  canSend = false;
  throwOnSend = true;
  await assert.rejects(requestSignInLink("a@b.co"), /mailer down/);
  throwOnSend = false;
  canSend = true;
  assert.deepEqual(await requestSignInLink("a@b.co"), { ok: true });
  assert.equal(sent.length, 1);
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
