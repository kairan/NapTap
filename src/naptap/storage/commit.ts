import { emptyState, sameStoredLog } from "./storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";

export type CommitResult = {
  state: LogState;
  saveError: boolean;
  saved: boolean;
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
export type LogRecipe = (state: LogState, at: Date) => LogState;

export function commitState(
  state: LogState,
  recipe: LogRecipe,
  save: (state: LogState) => boolean,
  at: Date,
  saveError = false,
): CommitResult {
  const next = recipe(state, at);
  if (next === state) {
    return { state, saveError, saved: false };
  }
  if (save(next)) {
    return { state: next, saveError: false, saved: true };
  }
  return { state, saveError: true, saved: false };
}

export type CommitOptions = {
  /**
   * A failed Save changes nothing and does not raise the save-failed notice. For writes the
   * parent did not just ask for (the assistant inbox, ADR 0002): the caller tries again later.
   */
  quiet?: boolean;
};

export function commitMemory(
  memory: LogMemory,
  recipe: LogRecipe,
  save: (state: LogState) => boolean,
  at: Date,
  options: CommitOptions = {},
): { memory: LogMemory; ok: boolean } {
  const result = commitState(memory.store, recipe, save, at, memory.saveError);
  return {
    memory: {
      ...memory,
      store: result.state,
      // A quiet commit that did not save leaves the notice as it was.
      saveError: options.quiet && !result.saved ? memory.saveError : result.saveError,
    },
    ok: result.saved,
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
