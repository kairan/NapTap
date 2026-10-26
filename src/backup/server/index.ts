import "server-only";
import { createPostgresStore } from "./postgres.ts";
import { connectPostgres } from "./sql.ts";
import { createStore, filePersistence, type BackupStore } from "./store.ts";

const globalForStore = globalThis as { naptapBackupStore?: BackupStore };

function storeFromEnv(): BackupStore {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) return createPostgresStore(connectPostgres(databaseUrl));
  return createStore(filePersistence(process.env.NAPTAP_BACKUP_DEV_FILE ?? ".data/backup-dev.json"));
}

// The one place that picks the store: Postgres when DATABASE_URL is set (Vercel/Neon),
// otherwise the JSON file for local development and tests.
export function getStore(): BackupStore {
  globalForStore.naptapBackupStore ??= storeFromEnv();
  return globalForStore.naptapBackupStore;
}

/** Tests that stub env vars need a fresh pick. */
export function resetStoreCache(): void {
  delete globalForStore.naptapBackupStore;
}
