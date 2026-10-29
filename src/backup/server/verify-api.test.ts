// @vitest-environment node
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, test, vi } from "vitest";
import { GET, POST } from "../../app/api/auth/verify/route.ts";
import { hashToken } from "./tokens.ts";
import { createStore, memoryPersistence, type BackupStore } from "./store.ts";

let store: BackupStore;

vi.mock("./index.ts", () => ({ getStore: () => store }));
vi.mock("./session.ts", () => ({
  SESSION_COOKIE: "naptap_session",
  createSession: async (accountId: string) => `session-for-${accountId}`,
  sessionCookieOptions: () => ({ httpOnly: true, path: "/" }),
}));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  store = createStore(memoryPersistence());
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function issueToken(): Promise<string> {
  const account = await store.accountForEmail("a@b.co");
  await store.saveLoginToken(account.id, hashToken("secret-token"), Date.now() + 60_000);
  return "secret-token";
}

function post(token: string | null): NextRequest {
  const body = new URLSearchParams(token === null ? {} : { token });
  return new NextRequest("http://naptap.test/api/auth/verify", { method: "POST", body });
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
  const notAForm = new NextRequest("http://naptap.test/api/auth/verify", { method: "POST", body: "nope" });
  const response = await POST(notAForm);
  assert.equal(new URL(response.headers.get("location") ?? "").search, "?failed=1");
});

test("both answer 404 while the cloud flag is off", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.equal(GET(new NextRequest("http://naptap.test/api/auth/verify?token=x")).status, 404);
  assert.equal((await POST(post("x"))).status, 404);
});
