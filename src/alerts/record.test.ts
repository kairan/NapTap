// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { createStore, memoryPersistence, type BackupStore } from "@/backup/server/store";
import { counted, recordOutcome } from "./record.ts";

let store: BackupStore;
vi.mock("@/backup/server", () => ({ getStore: () => store }));

const NOW = Date.parse("2026-11-03T12:00:00Z");
const today = () => store.outcomeCounts("2026-11-03", "2026-11-03");

beforeEach(() => {
  store = createStore(memoryPersistence());
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("a route counts its answers of 400 and up by status, and not its successes", async () => {
  const statuses = [200, 204, 303, 401, 409, 409, 500];
  const route = counted("backup.put", async (status: number) => new Response(null, { status }));
  for (const status of statuses) assert.equal((await route(status)).status, status);
  assert.deepEqual(
    (await today()).map((row) => [row.outcome, row.count]),
    [
      ["401", 1],
      ["409", 2],
      ["500", 1],
    ],
  );
});

test("a route that throws is counted as an error and the error still reaches Next", async () => {
  const route = counted("backup.get", async () => {
    throw new Error("database gone");
  });
  await assert.rejects(route(), /database gone/);
  assert.deepEqual(await today(), [{ day: "2026-11-03", name: "backup.get", outcome: "error", count: 1 }]);
});

test("a count that cannot be stored is logged, and the request it counts is not failed", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  store.countOutcome = async () => {
    throw new Error("database gone");
  };
  const route = counted("backup.put", async () => new Response(null, { status: 503 }));
  assert.equal((await route()).status, 503);
  await recordOutcome("signin.request", "sent");
  assert.equal(error.mock.calls.length, 2);
  assert.match(String(error.mock.calls[0][0]), /could not count backup\.put 503/);
});

test("with the cloud flag off nothing is counted, and the store is not even picked", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  const pick = vi.fn(() => store);
  store.countOutcome = pick as unknown as BackupStore["countOutcome"];
  await counted("session.get", async () => new Response(null, { status: 404 }))();
  await recordOutcome("cron.cleanup", "error");
  assert.equal(pick.mock.calls.length, 0);
});
