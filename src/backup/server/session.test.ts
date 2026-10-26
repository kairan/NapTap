// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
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

test("development falls back to the request's host", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NAPTAP_PUBLIC_URL", "");
  assert.equal(await publicOrigin(), "https://evil.example");
});
