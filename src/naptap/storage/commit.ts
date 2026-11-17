import { emptyState, sameStoredLog } from "./storage.ts";
import type { Change } from "@/naptap/domain/change.ts";
import type { MessageKey } from "@/naptap/i18n.ts";
import type { LogState } from "@/naptap/domain/types.ts";

/**
 * How a commit went. Only `saved` changed the log; the others leave it as it was, and each says
 * why, so a form closes on "unchanged", shows `problem` on "refused" and asks for a retry on
 * "storage".
 */
export type CommitOutcome<P extends string = MessageKey> =
  | { ok: true; how: "saved" }
  | { ok: true; how: "unchanged" }
  | { ok: false; how: "refused"; problem: P }
  | { ok: false; how: "storage" };

export type CommitResult<P extends string = MessageKey> = {
  state: LogState;
  saveError: boolean;
  outcome: CommitOutcome<P>;
};

export type LogMemory = {
  ready: boolean;
  recovered: boolean;
  store: LogState;
  saveError: boolean;
};

export const SERVER_SNAPSHOT: LogMemory = {
  ready: false,
  recovered: false,
  store: emptyState(),
  saveError: false,
};

/**
 * What a screen hands `commit`: the next log, built from the stored one. `at` is the clock as
 * `commit` runs, so a tap that writes a time is stamped with it and never with the shown second.
 */
export type LogRecipe<P extends string = MessageKey> = (state: LogState, at: Date) => Change<P>;

export function commitState<P extends string>(
  state: LogState,
  recipe: LogRecipe<P>,
  save: (state: LogState) => boolean,
  at: Date,
  saveError = false,
): CommitResult<P> {
  const change = recipe(state, at);
  switch (change.kind) {
    case "unchanged":
      return { state, saveError, outcome: { ok: true, how: "unchanged" } };
    case "refused":
      return { state, saveError, outcome: { ok: false, how: "refused", problem: change.problem } };
    case "changed":
      if (save(change.state)) {
        return { state: change.state, saveError: false, outcome: { ok: true, how: "saved" } };
      }
      return { state, saveError: true, outcome: { ok: false, how: "storage" } };
  }
}

export type CommitOptions = {
  /**
   * A failed Save changes nothing and does not raise the save-failed notice. For writes the
   * parent did not just ask for (the assistant inbox, ADR 0002): the caller tries again later.
   */
  quiet?: boolean;
};

export function commitMemory<P extends string>(
  memory: LogMemory,
  recipe: LogRecipe<P>,
  save: (state: LogState) => boolean,
  at: Date,
  options: CommitOptions = {},
): { memory: LogMemory; outcome: CommitOutcome<P> } {
  const result = commitState(memory.store, recipe, save, at, memory.saveError);
  const saved = result.outcome.ok && result.outcome.how === "saved";
  return {
    memory: {
      ...memory,
      store: result.state,
      // A quiet commit that did not save leaves the notice as it was.
      saveError: options.quiet && !saved ? memory.saveError : result.saveError,
    },
    outcome: result.outcome,
  };
}

/**
 * Another tab saved the log: follow it, so this tab's next commit starts from the
 * saved state instead of overwriting it. A damaged save is not followed.
 */
export function adoptSavedState(
  memory: LogMemory,
  saved: { state: LogState; recovered: boolean },
): LogMemory | null {
  if (saved.recovered) return null;
  if (sameStoredLog(saved.state, memory.store)) return null;
  return { ...memory, store: saved.state };
}
