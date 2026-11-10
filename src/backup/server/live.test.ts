// @vitest-environment node
import assert from "node:assert/strict";
import { Effect } from "effect";
import { afterEach, beforeEach, test, vi } from "vitest";
import { backupRoutes } from "./backup-api.ts";
import { resetStoreCache } from "../../server/index.ts";
import { ServerLive, Store } from "../../server/services.ts";

// The JSON file store is for development: in production without DATABASE_URL the services the
// routes run on cannot be built, and a route ends in a throw (Next answers 500), never an answer.
beforeEach(() => {
  resetStoreCache();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetStoreCache();
});

test("in production without DATABASE_URL the services cannot be built", async () => {
  await assert.rejects(Effect.runPromise(Effect.provide(Store, ServerLive)), /DATABASE_URL is required/);
});

test("a route on them rejects instead of answering", async () => {
  const { GET, PUT } = backupRoutes(ServerLive);
  await assert.rejects(GET(new Request("http://naptap.test/api/backup")), /DATABASE_URL is required/);
  await assert.rejects(
    PUT(new Request("http://naptap.test/api/backup", { method: "PUT", body: "{}" })),
    /DATABASE_URL is required/,
  );
});

test("with the flag off the route is a 404 and builds nothing", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.equal((await backupRoutes(ServerLive).GET(new Request("http://naptap.test/api/backup"))).status, 404);
});
