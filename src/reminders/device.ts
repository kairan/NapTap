// The phone's device secret for reminders (ADR 0012): made once, kept beside the log (not in it,
// so a restore or a cloud copy never moves it to another phone), and sent as a bearer. The server
// keeps only its hash. Storage can throw (a private window, blocked site data), and then there is
// simply no device.

export const DEVICE_KEY = "naptap.reminders.device.v1";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

const SECRET = /^[A-Za-z0-9_-]{43}$/;

export function readDeviceSecret(storage = defaultStorage()): string | null {
  try {
    const value = storage?.getItem(DEVICE_KEY) ?? null;
    return value !== null && SECRET.test(value) ? value : null;
  } catch {
    return null;
  }
}

function newSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The secret, made now if there is none. Null when it cannot be kept. */
export function ensureDeviceSecret(storage = defaultStorage()): string | null {
  const existing = readDeviceSecret(storage);
  if (existing) return existing;
  const secret = newSecret();
  try {
    storage?.setItem(DEVICE_KEY, secret);
  } catch {
    return null;
  }
  return readDeviceSecret(storage);
}

export function forgetDeviceSecret(storage = defaultStorage()): void {
  try {
    storage?.removeItem(DEVICE_KEY);
  } catch {
    // Nothing kept, nothing to forget.
  }
}
