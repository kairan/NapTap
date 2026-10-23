import "server-only";
import { createStore, filePersistence, type BackupStore } from "./store.ts";

const globalForStore = globalThis as { naptapBackupStore?: BackupStore };

// The one place that picks the store. A hosted database replaces the file store here.
export function getStore(): BackupStore {
  globalForStore.naptapBackupStore ??= createStore(
    filePersistence(process.env.NAPTAP_BACKUP_DEV_FILE ?? ".data/backup-dev.json"),
  );
  return globalForStore.naptapBackupStore;
}
