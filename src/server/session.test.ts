// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { publicOrigin } from "./session.ts";

const requestHeaders = new Map([
  ["host", "evil.example"],
  ["x-forwarded-host", "evil.example"],
  ["x-forwarded-proto", "https"],
]);

vi.mock("next/headers", () => ({
  headers: async () => ({ get: (name: string) => requestHeaders.get(name) ?? null }),
  cookies: async () => ({ get: () => undefined, delete: () => undefined }),
}));
vi.mock("./index.ts", () => ({ getStore: () => ({}) }));

// The machine running the tests may itself be a Vercel Preview; each test sets these when it means to.
beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("VERCEL_BRANCH_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("NAPTAP_PUBLIC_URL wins, without a trailing slash", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "https://naptap.example/");
  assert.equal(await publicOrigin(), "https://naptap.example");
});

test("production without it has no origin: a link is never built from a request header", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "");
  assert.ok((await publicOrigin()) === null);
});

test("in production a value that is not an https origin is no origin: no relative or http link is mailed", async () => {
  vi.stubEnv("NODE_ENV", "production");
  for (const bad of ["naptap.example", "http://naptap.example", "https://naptap.example/app", "/", "ftp://x.example"]) {
    vi.stubEnv("NAPTAP_PUBLIC_URL", bad);
    assert.ok((await publicOrigin()) === null, bad);
  }
});

test("in development http is fine, and a bare host is still not an origin", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "http://localhost:43123/");
  assert.equal(await publicOrigin(), "http://localhost:43123");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "localhost:43123");
  assert.ok((await publicOrigin()) === null);
});

test("development falls back to the request's host", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "");
  assert.equal(await publicOrigin(), "https://evil.example");
});

test("a Vercel Preview without it uses its branch's own address, never the request's", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_BRANCH_URL", "naptap-git-some-branch-kairans-projects.vercel.app");
  assert.equal(await publicOrigin(), "https://naptap-git-some-branch-kairans-projects.vercel.app");
});

test("NAPTAP_PUBLIC_URL still wins on a Preview", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "https://naptap.example");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_BRANCH_URL", "naptap-git-some-branch-kairans-projects.vercel.app");
  assert.equal(await publicOrigin(), "https://naptap.example");
});

test("Vercel Production never falls back to the branch address: it fails closed", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_BRANCH_URL", "naptap-git-main-kairans-projects.vercel.app");
  assert.ok((await publicOrigin()) === null);
});

test("a Preview branch address that is not a bare vercel.app host is no origin", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "");
  vi.stubEnv("VERCEL_ENV", "preview");
  for (const bad of ["", "https://x.vercel.app", "x.vercel.app/path", "evil.example", "x.vercel.app.evil.example"]) {
    vi.stubEnv("VERCEL_BRANCH_URL", bad);
    assert.ok((await publicOrigin()) === null, bad);
  }
});
