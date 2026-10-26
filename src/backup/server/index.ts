import "server-only";
import { createPostgresStore } from "./postgres.ts";
import { connectPostgres } from "./sql.ts";
import { createStore, filePersistence, type BackupStore } from "./store.ts";

const globalForStore = globalThis as { naptapBackupStore?: BackupStore };

function storeFromEnv(): BackupStore {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) return createPostgresStore(connectPostgres(databaseUrl));
  // The JSON file is for development and tests. On a serverless host its filesystem is read-only
  // or private to one instance, so accounts would vanish between requests while sign-in seemed
  // to work: refuse instead.
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is required in production: the JSON file store is for development only");
  }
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
