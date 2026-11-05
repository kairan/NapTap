// @vitest-environment node
import assert from "node:assert/strict";
import { Layer } from "effect";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, test, vi } from "vitest";
import { dayOf } from "@/alerts/outcomes.ts";
import { hashToken } from "./tokens.ts";
import { Store } from "./services.ts";
import { createStore, memoryPersistence, type Account, type BackupStore } from "./store.ts";
import { verifyRoute } from "./verify-api.ts";

let store: BackupStore;
let sessionFails = false;

const POST = verifyRoute(Layer.sync(Store, () => store));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  store = createStore(memoryPersistence());
  sessionFails = false;
  const createSession = store.createSession;
  store.createSession = async (...args) => {
    if (sessionFails) throw new Error("session write failed");
    return createSession(...args);
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function issueToken(): Promise<string> {
  const account = await store.accountForEmail("a@b.co");
  await store.saveLoginToken(account.id, hashToken("secret-token"), Date.now() + 60_000);
  return "secret-token";
}

// The account the session cookie set by the response opens, or null when it sets none.
async function sessionOf(response: Response): Promise<Account | null> {
  const token = /naptap_session=([^;]+)/.exec(response.headers.get("set-cookie") ?? "")?.[1];
  return token ? store.accountForSession(hashToken(token), Date.now()) : null;
}

// Where a redirect points, resolved the way the browser does against the page that posted.
function where(response: Response): URL {
  return new URL(response.headers.get("location") ?? "", "http://naptap.test/");
}

// A form POST from /sign-in: same-origin by Sec-Fetch-Site, which the page's no-referrer policy
// does not change (it makes Origin "null").
function post(token: string | null, headers: Record<string, string> = { "sec-fetch-site": "same-origin" }): NextRequest {
  const body = new URLSearchParams(token === null ? {} : { token });
  return new NextRequest("http://naptap.test/api/auth/verify", { method: "POST", body, headers });
}

test("the POST signs in with a 303 and uses the token up", async () => {
  const token = await issueToken();
  const response = await POST(post(token));
  assert.equal(response.status, 303);
  assert.equal(where(response).search, "");
  assert.equal((await sessionOf(response))?.email, "a@b.co");
  assert.equal(response.headers.get("cache-control"), "no-store");

  const again = await POST(post(token));
  assert.equal(again.status, 303);
  assert.equal(where(again).pathname, "/sign-in");
  assert.equal(where(again).search, "?failed=1");
  assert.ok(again.headers.get("set-cookie") === null);
});

test("a missing, empty or unknown token fails without a session", async () => {
  for (const token of [null, "", "never-issued"]) {
    const response = await POST(post(token));
    assert.equal(where(response).search, "?failed=1");
    assert.ok(response.headers.get("set-cookie") === null);
  }
  const notAForm = new NextRequest("http://naptap.test/api/auth/verify", {
    method: "POST",
    body: "nope",
    headers: { "sec-fetch-site": "same-origin" },
  });
  const response = await POST(notAForm);
  assert.equal(where(response).search, "?failed=1");
});

test("a POST from another site is refused and leaves the token usable", async () => {
  const token = await issueToken();
  const refused: Record<string, string>[] = [
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    { "sec-fetch-site": "none" },
    // No Sec-Fetch-Site (an old browser): Origin decides, and "null" or another host is no.
    { origin: "null" },
    { origin: "http://evil.test", host: "naptap.test" },
    {},
  ];
  for (const headers of refused) {
    const response = await POST(post(token, headers));
    assert.equal(response.status, 403, JSON.stringify(headers));
    assert.ok(response.headers.get("set-cookie") === null);
  }
  const ok = await POST(post(token));
  assert.equal((await sessionOf(ok))?.email, "a@b.co");
});

test("without Sec-Fetch-Site, an Origin on this host is accepted", async () => {
  const token = await issueToken();
  const response = await POST(post(token, { origin: "http://naptap.test", host: "naptap.test" }));
  assert.equal((await sessionOf(response))?.email, "a@b.co");
});

test("a failure keeps the response out of caches", async () => {
  const response = await POST(post("never-issued"));
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
});

test("a database error offers the same button again, with the token, instead of a blank 500", async () => {
  const consume = vi.spyOn(store, "consumeLoginToken").mockRejectedValueOnce(new Error("connection refused"));
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const response = await POST(post("a-token"));
  assert.equal(response.status, 303);
  const location = where(response);
  assert.equal(location.pathname, "/sign-in");
  assert.equal(location.searchParams.get("token"), "a-token");
  assert.equal(location.searchParams.get("error"), "1");
  assert.ok(response.headers.get("set-cookie") === null);
  assert.equal(response.headers.get("cache-control"), "no-store");
  // The token is not in the log line.
  assert.ok(!JSON.stringify(log.mock.calls).includes("a-token"));
  consume.mockRestore();
  log.mockRestore();
});

test("a failure after the token was used asks for a new link, not a retry that cannot work", async () => {
  const token = await issueToken();
  sessionFails = true;
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const response = await POST(post(token));
  const location = where(response);
  assert.equal(location.pathname, "/sign-in");
  assert.equal(location.searchParams.get("failed"), "1");
  assert.ok(!location.searchParams.has("token"));
  assert.ok(response.headers.get("set-cookie") === null);
  assert.ok(!JSON.stringify(log.mock.calls).includes(token));
  log.mockRestore();
});

test("signing in ends the session of the cookie it replaces, even one of another account", async () => {
  const other = await store.accountForEmail("other@b.co");
  await store.createSession(other.id, hashToken("old-cookie"), Date.now() + 60_000);
  const token = await issueToken();
  const response = await POST(post(token, { "sec-fetch-site": "same-origin", cookie: "naptap_session=old-cookie" }));
  assert.equal((await sessionOf(response))?.email, "a@b.co");
  // The old bearer token no longer opens anything.
  assert.ok((await store.accountForSession(hashToken("old-cookie"), Date.now())) === null);
});

test("a sign-in that fails keeps the session it did not replace", async () => {
  const other = await store.accountForEmail("other@b.co");
  await store.createSession(other.id, hashToken("old-cookie"), Date.now() + 60_000);
  const cookie = { "sec-fetch-site": "same-origin", cookie: "naptap_session=old-cookie" };
  await POST(post("never-issued", cookie));
  const token = await issueToken();
  sessionFails = true;
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await POST(post(token, cookie));
  log.mockRestore();
  assert.deepEqual(await store.accountForSession(hashToken("old-cookie"), Date.now()), other);
});

test("a session that cannot be ended is logged and does not block the sign-in", async () => {
  const token = await issueToken();
  const end = vi.spyOn(store, "deleteSession").mockRejectedValueOnce(new Error("connection reset"));
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const response = await POST(post(token, { "sec-fetch-site": "same-origin", cookie: "naptap_session=old-cookie" }));
  assert.equal(where(response).pathname, "/");
  assert.equal((await sessionOf(response))?.email, "a@b.co");
  assert.equal(log.mock.calls.length, 1);
  assert.match(String(log.mock.calls[0][0]), /previous session/);
  assert.ok(!JSON.stringify(log.mock.calls).includes("old-cookie"));
  end.mockRestore();
  log.mockRestore();
});

test("a sign-in with no cookie ends no session", async () => {
  const end = vi.spyOn(store, "deleteSession");
  const token = await issueToken();
  await POST(post(token));
  assert.equal(end.mock.calls.length, 0);
  end.mockRestore();
});

test("the POST answers 404 while the cloud flag is off", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.equal((await POST(post("x"))).status, 404);
});

test("each way a sign-in ends is counted once, under its own outcome", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await POST(post("x", { "sec-fetch-site": "cross-site" }));
  await POST(post(null));
  await POST(post("never-issued"));
  vi.spyOn(store, "consumeLoginToken").mockRejectedValueOnce(new Error("connection refused"));
  await POST(post("a-token"));
  sessionFails = true;
  await POST(post(await issueToken()));
  sessionFails = false;
  await POST(post(await issueToken()));
  log.mockRestore();
  const today = dayOf(Date.now());
  const counts = Object.fromEntries(
    (await store.outcomeCounts(today, today))
      .filter((row) => row.name === "signin.verify")
      .map((row) => [row.outcome, row.count]),
  );
  assert.deepEqual(counts, {
    "cross-site": 1,
    "link-failed": 2,
    "db-error": 1,
    "session-error": 1,
    "signed-in": 1,
  });
});
