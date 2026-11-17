/**
 * What a screen shows of a call it waits on: nothing asked yet, the call out, its answer, or a
 * failure. The failure carries its own retry, so a screen that switches over `kind` (the
 * switch-exhaustiveness lint holds it to every member) cannot draw an error with no way out, or
 * leave the error out and keep a spinner it cannot leave (AGENTS.md, *Every answer has an exit*).
 */
export type Remote<T> =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; value: T }
  | { kind: "error"; retry: () => void };

export const idle: Remote<never> = { kind: "idle" };

export const loading: Remote<never> = { kind: "loading" };

export function ok<T>(value: T): Remote<T> {
  return { kind: "ok", value };
}

export function failed(retry: () => void): Remote<never> {
  return { kind: "error", retry };
}

/** The answer, or null while there is none (idle, loading or failed). */
export function valueOf<T>(remote: Remote<T>): T | null {
  return remote.kind === "ok" ? remote.value : null;
}
