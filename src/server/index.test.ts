// @vitest-environment node
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test, vi } from "vitest";
import { getStore, resetStoreCache } from "./index.ts";

const directory = mkdtempSync(join(tmpdir(), "naptap-getstore-"));

afterEach(() => {
  resetStoreCache();
  vi.unstubAllEnvs();
});

test("getStore refuses to fall back to the JSON file in production", () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("NODE_ENV", "production");
  resetStoreCache();
  assert.throws(() => getStore(), /DATABASE_URL is required in production/);
});

test("getStore uses the JSON file when DATABASE_URL is unset", async () => {
  const path = join(directory, "dev.json");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("NAPTAP_BACKUP_DEV_FILE", path);
  resetStoreCache();
  const store = getStore();
  const account = await store.accountForEmail("a@b.co");
  await store.putBackup(account.id, 0, "h", "{}", 1_000);
  resetStoreCache();
  assert.equal((await getStore().getBackup(account.id))?.body, "{}");
  rmSync(directory, { recursive: true, force: true });
});
