/**
 * What a screen shows of a call it waits on: nothing asked yet, the call out, its answer, or a
 * failure. The failure carries its own retry, so a screen that switches over `kind` (the
 * switch-exhaustiveness lint holds it to every member) cannot draw an error with no way out, or
 * leave the error out and keep a spinner it cannot leave (AGENTS.md, *Every answer has an exit*).
 */
export type Remote<T, E = null> =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; value: T }
  | { kind: "error"; error: E; retry: () => void };

export const idle: Remote<never, never> = { kind: "idle" };

export const loading: Remote<never, never> = { kind: "loading" };

export function ok<T>(value: T): Remote<T, never> {
  return { kind: "ok", value };
}

export function failed(retry: () => void): Remote<never> {
  return { kind: "error", error: null, retry };
}

/** A failure that says which of several calls it was, for a screen that draws them apart. */
export function failedWith<E>(error: E, retry: () => void): Remote<never, E> {
  return { kind: "error", error, retry };
}

/** The answer, or null while there is none (idle, loading or failed). */
export function valueOf<T>(remote: Remote<T, unknown>): T | null {
  return remote.kind === "ok" ? remote.value : null;
}
