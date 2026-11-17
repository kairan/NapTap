import type { MessageKey } from "@/naptap/i18n.ts";
import type { LogState } from "./types.ts";

/**
 * What a change to the log decided. "Nothing to do" and "refused" both leave the log as it was,
 * and only this says which: a form closes on the first and shows `problem` on the second.
 */
export type Change<P extends string = MessageKey> =
  | { kind: "changed"; state: LogState }
  | { kind: "unchanged" }
  | { kind: "refused"; problem: P };

export function changed(state: LogState): Change<never> {
  return { kind: "changed", state };
}

export const unchanged: Change<never> = { kind: "unchanged" };

export function refused<P extends string>(problem: P): Change<P> {
  return { kind: "refused", problem };
}

/** The log after the change: the new one, or the one it started from. */
export function stateAfter(state: LogState, change: Change<string>): LogState {
  return change.kind === "changed" ? change.state : state;
}

/** Runs changes one after another on what the last one left; the first refusal stops them. */
export function chain<P extends string>(state: LogState, steps: readonly ((state: LogState) => Change<P>)[]): Change<P> {
  let current = state;
  let any = false;
  for (const step of steps) {
    const change = step(current);
    if (change.kind === "refused") return change;
    if (change.kind === "changed") {
      current = change.state;
      any = true;
    }
  }
  return any ? changed(current) : unchanged;
}
