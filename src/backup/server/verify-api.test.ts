// @vitest-environment node
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, test, vi } from "vitest";
import { GET, POST } from "../../app/api/auth/verify/route.ts";
import { hashToken } from "./tokens.ts";
import { createStore, memoryPersistence, type BackupStore } from "./store.ts";

let store: BackupStore;

vi.mock("./index.ts", () => ({ getStore: () => store }));
let sessionFails = false;
vi.mock("./session.ts", () => ({
  SESSION_COOKIE: "naptap_session",
  createSession: async (accountId: string) => {
    if (sessionFails) throw new Error("session write failed");
    return `session-for-${accountId}`;
  },
  sessionCookieOptions: () => ({ httpOnly: true, path: "/" }),
}));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  store = createStore(memoryPersistence());
  sessionFails = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function issueToken(): Promise<string> {
  const account = await store.accountForEmail("a@b.co");
  await store.saveLoginToken(account.id, hashToken("secret-token"), Date.now() + 60_000);
  return "secret-token";
}

// A form POST from /entrar: same-origin by Sec-Fetch-Site, which the page's no-referrer policy
// does not change (it makes Origin "null").
function post(token: string | null, headers: Record<string, string> = { "sec-fetch-site": "same-origin" }): NextRequest {
  const body = new URLSearchParams(token === null ? {} : { token });
  return new NextRequest("http://naptap.test/api/auth/verify", { method: "POST", body, headers });
}

test("a GET, which is all a mail scanner does, forwards to the page and spends nothing", async () => {
  const token = await issueToken();
  const response = GET(new NextRequest(`http://naptap.test/api/auth/verify?token=${token}`));
  assert.equal(new URL(response.headers.get("location") ?? "").pathname, "/entrar");
  assert.equal(new URL(response.headers.get("location") ?? "").searchParams.get("token"), token);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.ok(response.headers.get("set-cookie") === null);
  // The token is still good for the parent's tap.
  const tapped = await POST(post(token));
  assert.equal(new URL(tapped.headers.get("location") ?? "").pathname, "/");
  assert.match(tapped.headers.get("set-cookie") ?? "", /naptap_session=session-for-/);
});

test("the POST signs in with a 303 and uses the token up", async () => {
  const token = await issueToken();
  const response = await POST(post(token));
  assert.equal(response.status, 303);
  assert.equal(new URL(response.headers.get("location") ?? "").search, "");
  assert.match(response.headers.get("set-cookie") ?? "", /naptap_session=session-for-/);
  assert.equal(response.headers.get("cache-control"), "no-store");

  const again = await POST(post(token));
  assert.equal(again.status, 303);
  assert.equal(new URL(again.headers.get("location") ?? "").pathname, "/entrar");
  assert.equal(new URL(again.headers.get("location") ?? "").search, "?failed=1");
  assert.ok(again.headers.get("set-cookie") === null);
});

test("a missing, empty or unknown token fails without a session", async () => {
  for (const token of [null, "", "never-issued"]) {
    const response = await POST(post(token));
    assert.equal(new URL(response.headers.get("location") ?? "").search, "?failed=1");
    assert.ok(response.headers.get("set-cookie") === null);
  }
  const notAForm = new NextRequest("http://naptap.test/api/auth/verify", {
    method: "POST",
    body: "nope",
    headers: { "sec-fetch-site": "same-origin" },
  });
  const response = await POST(notAForm);
  assert.equal(new URL(response.headers.get("location") ?? "").search, "?failed=1");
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
  assert.match(ok.headers.get("set-cookie") ?? "", /naptap_session=session-for-/);
});

test("without Sec-Fetch-Site, an Origin on this host is accepted", async () => {
  const token = await issueToken();
  const response = await POST(post(token, { origin: "http://naptap.test", host: "naptap.test" }));
  assert.match(response.headers.get("set-cookie") ?? "", /naptap_session=session-for-/);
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
  const location = new URL(response.headers.get("location") ?? "");
  assert.equal(location.pathname, "/entrar");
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
  const location = new URL(response.headers.get("location") ?? "");
  assert.equal(location.pathname, "/entrar");
  assert.equal(location.searchParams.get("failed"), "1");
  assert.ok(!location.searchParams.has("token"));
  assert.ok(response.headers.get("set-cookie") === null);
  assert.ok(!JSON.stringify(log.mock.calls).includes(token));
  log.mockRestore();
});

test("both answer 404 while the cloud flag is off", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.equal(GET(new NextRequest("http://naptap.test/api/auth/verify?token=x")).status, 404);
  assert.equal((await POST(post("x"))).status, 404);
});
