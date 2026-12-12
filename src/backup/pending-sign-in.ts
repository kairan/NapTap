import { SIGN_IN_CODE_TTL_MS } from "./code-format.ts";

// Persists the email waiting for its 6-digit sign-in code across tab switches and iOS home-screen
// reloads while the parent switches to Mail to read the code.
export const PENDING_SIGN_IN_KEY = "naptap.signin.pending.v1";
export const PENDING_SIGN_IN_TTL_MS = SIGN_IN_CODE_TTL_MS;

export type PendingSignIn = { email: string; expiresAt: number };
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function parsePendingSignIn(raw: string | null, now: number): PendingSignIn | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const { email, expiresAt } = parsed as { email?: unknown; expiresAt?: unknown };
    if (typeof email !== "string" || !email || typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) {
      return null;
    }
    return expiresAt > now ? { email, expiresAt } : null;
  } catch {
    return null;
  }
}

export function loadPendingSignIn(now = Date.now(), storage = browserStorage()): PendingSignIn | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PENDING_SIGN_IN_KEY);
    const pending = parsePendingSignIn(raw, now);
    if (raw !== null && pending === null) storage.removeItem(PENDING_SIGN_IN_KEY);
    return pending;
  } catch {
    return null;
  }
}

export function savePendingSignIn(email: string, now = Date.now(), storage = browserStorage()): PendingSignIn {
  const next: PendingSignIn = { email, expiresAt: now + PENDING_SIGN_IN_TTL_MS };
  if (!storage) return next;
  try {
    storage.setItem(PENDING_SIGN_IN_KEY, JSON.stringify(next));
  } catch {
    // Private browsing or full storage: the form still works in memory for this visit.
  }
  return next;
}

export function clearPendingSignIn(storage = browserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(PENDING_SIGN_IN_KEY);
  } catch {
    // Nothing to clear.
  }
}
