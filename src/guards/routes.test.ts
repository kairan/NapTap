import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, test, vi } from "vitest";
import { resetStoreCache } from "@/server";

// With the flags off every route of the cloud copy, the assistant inbox and the reminders is a 404 (ADR 0001,
// 0002 and 0012), and it answers before it reads a cookie, a body or the store. A new route under
// src/app/api is picked up here by its path, so one that forgets the check fails this test (#73:
// the cron route did). It runs as production with no DATABASE_URL, where building the store
// throws: a host with the features off needs no database.
const API_DIR = join(process.cwd(), "src/app/api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return entry.name === "route.ts" ? [path] : [];
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  resetStoreCache();
});

test("there are routes to check", () => {
  assert.ok(routeFiles(API_DIR).length >= 6);
});

for (const file of routeFiles(API_DIR)) {
  const name = relative(API_DIR, file);
  test(`/api/${name.replace(/\/?route\.ts$/, "")} is a 404 with the flags off`, async () => {
    vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
    vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "");
    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "");
    resetStoreCache();
    const route = (await import(/* @vite-ignore */ file)) as Record<string, unknown>;
    const handlers = METHODS.filter((method) => typeof route[method] === "function");
    assert.ok(handlers.length > 0, "the route exports no HTTP method");
    for (const method of handlers) {
      const init = method === "GET" ? undefined : { method, body: "{}" };
      const response = await (route[method] as (request: NextRequest) => Promise<Response>)(
        new NextRequest("http://localhost/api/x", init),
      );
      assert.equal(response.status, 404, `${method} did not answer 404`);
    }
  });
}

// Each route's failures reach the operator's daily report (ADR 0006): a route wraps its handlers
// in counted(), or counts its own outcomes (sign-in, in verifyRoute), or is the cron that sends
// the report.
test("every route counts its outcomes for the daily report", () => {
  const silent = routeFiles(API_DIR)
    .filter((file) => !/\bcounted\(|\brecordOutcome\(|\bverifyRoute\b|\bcleanupRoute\b/.test(readFileSync(file, "utf8")))
    .map((file) => relative(API_DIR, file));
  assert.deepEqual(silent, []);
});
