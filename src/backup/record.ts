export const BACKUP_KEY = "naptap.backup.v1";
/** Every write of the record, and every upload, holds this Web Lock (taken before the inbox's). */
export const BACKUP_LOCK_NAME = "naptap.backup";

export type Pending = { hash: string; baseVersion: number };

/**
 * What this phone remembers about its backup (ADR 0001, section 5). The phone is
 * linked to an account only while this record exists.
 */
export type BackupRecord = {
  accountId: string;
  /** The version of the last snapshot this phone uploaded or restored. */
  version: number;
  /** The hash of that snapshot's contents. The log is waiting when its hash differs. */
  uploadedHash: string | null;
  /** An upload that was sent and not yet answered. */
  pending: Pending | null;
  /** ISO time of the last upload or restore, for the status on Conta. */
  uploadedAt: string | null;
};

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

// The record is read by React through useSyncExternalStore, so every write tells it.
const listeners = new Set<() => void>();

export function subscribeBackupRecord(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === BACKUP_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The saved text, a stable value to compare between renders. */
export function backupRecordSnapshot(): string | null {
  try {
    return localStorage.getItem(BACKUP_KEY);
  } catch {
    return null;
  }
}

export function recordFromSnapshot(raw: string | null): BackupRecord | null {
  try {
    return raw === null ? null : parseBackupRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

export function loadBackupRecord(storage: StorageLike = defaultStorage()): BackupRecord | null {
  try {
    const raw = storage.getItem(BACKUP_KEY);
    return raw === null ? null : parseBackupRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveBackupRecord(
  record: BackupRecord,
  storage: StorageLike = defaultStorage(),
): boolean {
  try {
    storage.setItem(BACKUP_KEY, JSON.stringify({ v: 1, ...record }));
    notify();
    return true;
  } catch {
    return false;
  }
}

export function clearBackupRecord(storage: StorageLike = defaultStorage()): void {
  try {
    storage.removeItem(BACKUP_KEY);
    notify();
  } catch {
    // Nothing to clear, or the browser refuses: the phone stays as it is.
  }
}

/** A record as storage hands it back, so a copy in memory and a stored one compare by content. */
export function storedRecordForm(record: BackupRecord | null): string {
  return JSON.stringify(record === null ? null : parseBackupRecord(JSON.parse(JSON.stringify(record))));
}

export function parseBackupRecord(value: unknown): BackupRecord | null {
  if (!isRecord(value) || typeof value.accountId !== "string" || !value.accountId) return null;
  if (!isVersion(value.version)) return null;
  const pending = isRecord(value.pending)
    ? typeof value.pending.hash === "string" && isVersion(value.pending.baseVersion)
      ? { hash: value.pending.hash, baseVersion: value.pending.baseVersion }
      : null
    : null;
  return {
    accountId: value.accountId,
    version: value.version,
    uploadedHash: typeof value.uploadedHash === "string" ? value.uploadedHash : null,
    pending,
    uploadedAt: typeof value.uploadedAt === "string" ? value.uploadedAt : null,
  };
}

function defaultStorage(): StorageLike {
  if (typeof localStorage === "undefined") {
    return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
  }
  return localStorage;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
