import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import { CONSENT_VERSION } from "../consent.ts";
import { hashState, snapshotJson, snapshotOf } from "../snapshot.ts";
import { backupRoutes } from "./backup-api.ts";
import { servicesOver } from "../../server/services.ts";
import { createStore, memoryPersistence, type Account, type ServerStore } from "../../server/store.ts";
import { hashSignInCode } from "../../server/tokens.ts";

let store: ServerStore;
let account: Account | null;
let sessionFailure: Error | null;

const { GET, PUT } = backupRoutes(
  servicesOver(
    () => store,
    async () => {
      if (sessionFailure) throw sessionFailure;
      return account;
    },
  ),
);

const state: LogState = {
  ...emptyState(),
  baby: { name: "Lia", birthDate: "2026-05-01" },
  entries: [
    { id: "a", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" },
  ],
};

const extra: LogState["entries"][number] = {
  id: "b",
  kind: "diaper",
  at: "2026-10-20T09:00:00.000Z",
  condition: "dirty",
  note: "",
};

function put(
  payload: unknown,
  headers: Record<string, string> = {},
  text = JSON.stringify(payload),
): Request {
  return new Request("http://naptap.test/api/backup", {
    method: "PUT",
    body: text,
    headers: {
      host: "naptap.test",
      origin: "http://naptap.test",
      "content-type": "application/json",
      ...headers,
    },
  });
}

function upload(next: LogState, baseVersion: number) {
  return {
    accountId: account?.id ?? "nobody",
    baseVersion,
    hash: hashState(next),
    body: snapshotJson(snapshotOf(next)),
  };
}

function get(accountId: string): Request {
  return new Request("http://naptap.test/api/backup", {
    headers: { "x-naptap-account": accountId },
  });
}

// What using a sign-in code that carries the consent does to the account.
async function agree(who: Account) {
  await store.saveSignInCode(who.id, hashSignInCode(who.id, "123456"), Date.now() + 60_000, CONSENT_VERSION);
  await store.consumeLoginCode(who.email, "123456", Date.now(), 5, 300_000, {
    tokenHash: `session-${who.id}`,
    expiresAt: Date.now() + 60_000,
  });
}

beforeEach(async () => {
  sessionFailure = null;
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  store = createStore(memoryPersistence());
  account = await store.accountForEmail("a@b.co");
  await agree(account);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("everything is 404 while the flag is off", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.equal((await GET()).status, 404);
  assert.equal((await PUT(put(upload(state, 0)))).status, 404);
});

test("PUT without a session is 401", async () => {
  account = null;
  assert.equal((await PUT(put(upload(state, 0)))).status, 401);
  assert.equal((await GET()).status, 401);
});

test("PUT from an account that has not agreed to the privacy note stores nothing", async () => {
  account = await store.accountForEmail("no-consent@b.co");
  const response = await PUT(put(upload(state, 0)));
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "consent-required" });
  assert.ok(await store.getBackup(account.id) === null);
  // The same phone, once the account has agreed (its sign-in link was used with the consent).
  await agree(account);
  assert.equal((await PUT(put(upload(state, 0)))).status, 200);
});

test("PUT from another origin, or with none, is 403", async () => {
  assert.equal((await PUT(put(upload(state, 0), { origin: "http://evil.test" }))).status, 403);
  assert.equal((await PUT(put(upload(state, 0), { origin: "" }))).status, 403);
});

test("PUT that is not JSON is 415", async () => {
  const response = await PUT(put(upload(state, 0), { "content-type": "text/plain" }));
  assert.equal(response.status, 415);
});

test("PUT that is too large is 413", async () => {
  const big = { ...upload(state, 0), body: "x".repeat(4 * 1024 * 1024 + 1) };
  assert.equal((await PUT(put(big))).status, 413);
});

test("PUT for another account than the session's stores nothing and is 401 wrong-account", async () => {
  const other = await store.accountForEmail("other@b.co");
  await agree(other);
  // The phone is linked to the other account, but this tab's cookie is now `account`.
  const response = await PUT(put({ ...upload(state, 0), accountId: other.id }));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "wrong-account" });
  assert.ok((await store.getBackup(account!.id)) === null);
  assert.ok((await store.getBackup(other.id)) === null);
});

test("PUT without an accountId, or with one that is not a non-empty string, is 400", async () => {
  const without: Record<string, unknown> = { ...upload(state, 0) };
  delete without.accountId;
  assert.equal((await PUT(put(without))).status, 400);
  for (const bad of [null, 7, "", {}, ["x"]]) {
    assert.equal((await PUT(put({ ...upload(state, 0), accountId: bad }))).status, 400);
  }
  assert.ok((await store.getBackup(account!.id)) === null);
});

test("GET for another account than the session's is 401 wrong-account, and sends no body", async () => {
  await PUT(put(upload(state, 0)));
  const mismatch = await GET(get("someone-else"));
  assert.equal(mismatch.status, 401);
  const text = JSON.stringify(await mismatch.json());
  assert.equal(text.includes("hash"), false);
  assert.equal(text.includes("wrong-account"), true);
  assert.equal((await GET(get(account!.id))).status, 200);
  assert.equal((await GET(get(""))).status, 400);
});

test("PUT with a bad shape, a bad body or a wrong hash is 400", async () => {
  assert.equal((await PUT(put(null, {}, "not json"))).status, 400);
  assert.equal((await PUT(put({ ...upload(state, 0), baseVersion: -1 }))).status, 400);
  assert.equal((await PUT(put({ ...upload(state, 0), hash: "abc" }))).status, 400);
  assert.equal((await PUT(put({ ...upload(state, 0), body: "{" }))).status, 400);
  assert.equal((await PUT(put({ ...upload(state, 0), body: "[]" }))).status, 400);
  const wrongHash = { ...upload(state, 0), hash: hashState(emptyState()) };
  assert.equal((await PUT(put(wrongHash))).status, 400);
});

test("PUT stores the first snapshot as version 1, then moves it forward", async () => {
  const first = await PUT(put(upload(state, 0)));
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { version: 1 });

  const next = { ...state, entries: [...state.entries, extra] };
  const second = await PUT(put(upload(next, 1)));
  assert.deepEqual(await second.json(), { version: 2 });
});

// ADR 0008: a body from a phone that still sends the baby (a tab opened before the change) is
// stored without it, so the server never holds a name or a birth date.
test("PUT of a body that carries a baby stores none of it", async () => {
  const old = JSON.stringify({ ...JSON.parse(snapshotJson(snapshotOf(state))), baby: { name: "Lia", birthDate: "2026-05-01" } });
  const response = await PUT(put({ ...upload(state, 0), body: old }));
  assert.equal(response.status, 200);
  const stored = (await store.getBackup(account!.id))?.body ?? "";
  assert.deepEqual(Object.keys(JSON.parse(stored)), ["version", "eventTypes", "entries"]);
  assert.ok(!stored.includes("Lia"));
  assert.ok(!stored.includes("2026-05-01"));
});

// ADR 0010: the parent's routine figures are part of the copy, so a restore on a new phone has them.
test("PUT stores the routine figures with the copy", async () => {
  const adjusted: LogState = { ...state, routine: [{ fromMonth: 4, wakeWindow: { min: 105, max: 135 } }] };
  const response = await PUT(put(upload(adjusted, 0)));
  assert.equal(response.status, 200);
  const stored = JSON.parse((await store.getBackup(account!.id))?.body ?? "{}");
  assert.deepEqual(stored.routine, adjusted.routine);
});

test("PUT of the same body again is 200 with the same version", async () => {
  await PUT(put(upload(state, 0)));
  const repeat = await PUT(put(upload(state, 0)));
  assert.equal(repeat.status, 200);
  assert.deepEqual(await repeat.json(), { version: 1 });
});

test("PUT from an old version is 409 with the current version, hash and summary", async () => {
  await PUT(put(upload(state, 0)));
  const next = { ...state, entries: [...state.entries, extra] };
  await PUT(put(upload(next, 1)));

  const stale = { ...state, entries: [] };
  const response = await PUT(put(upload(stale, 1)));
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), {
    version: 2,
    hash: hashState(next),
    summary: { entryCount: 2, latestEntryAt: "2026-10-20T09:00:00.000Z", adjustedAges: 0 },
  });
});

test("GET is 404 before any upload, then returns the snapshot", async () => {
  assert.equal((await GET()).status, 404);
  await PUT(put(upload(state, 0)));
  const response = await GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    version: 1,
    hash: hashState(state),
    body: snapshotJson(snapshotOf(state)),
    summary: { entryCount: 1, latestEntryAt: "2026-10-20T08:00:00.000Z", adjustedAges: 0 },
  });
});

// PUT runs in Effect (ADR 0004). A call it wraps that throws is a defect, not one of the typed
// answers: the route rejects with that same error, so Next sends a 500 and `counted` records
// "error". The session is read first, and reading it already calls getStore() when a cookie is
// there, so each wrapped call gets its own case, with every call before it succeeding.
test("PUT rejects with the error currentAccount throws", async () => {
  const failure = new Error("session store down");
  sessionFailure = failure;
  await assert.rejects(PUT(put(upload(state, 0))), (error) => error === failure);
});

test("PUT rejects with the error consentVersion throws", async () => {
  const failure = new Error("consent read failed");
  vi.spyOn(store, "consentVersion").mockRejectedValue(failure);
  await assert.rejects(PUT(put(upload(state, 0))), (error) => error === failure);
});

test("PUT rejects with the error reading the body throws", async () => {
  const failure = new Error("client went away");
  const request = put(upload(state, 0));
  Object.assign(request, { text: async () => Promise.reject(failure) });
  await assert.rejects(PUT(request), (error) => error === failure);
});

test("PUT rejects with the error putBackup throws, and answers nothing", async () => {
  const failure = new Error("connection lost");
  vi.spyOn(store, "putBackup").mockRejectedValue(failure);
  await assert.rejects(PUT(put(upload(state, 0))), (error) => error === failure);
});

test("GET rejects with the error currentAccount throws", async () => {
  const failure = new Error("session store down");
  sessionFailure = failure;
  await assert.rejects(GET(get(account?.id ?? "")), (error) => error === failure);
});

test("GET rejects with the error getBackup throws", async () => {
  const failure = new Error("connection lost");
  vi.spyOn(store, "getBackup").mockRejectedValue(failure);
  await assert.rejects(GET(get(account?.id ?? "")), (error) => error === failure);
});
