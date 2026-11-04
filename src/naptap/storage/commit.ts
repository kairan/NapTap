import { emptyState } from "./storage.ts";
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

export function commitState(
  state: LogState,
  recipe: (state: LogState) => LogState,
  save: (state: LogState) => boolean,
  saveError = false,
): CommitResult {
  const next = recipe(state);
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
  recipe: (state: LogState) => LogState,
  save: (state: LogState) => boolean,
  options: CommitOptions = {},
): { memory: LogMemory; ok: boolean } {
  const result = commitState(memory.store, recipe, save, memory.saveError);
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
  if (JSON.stringify(saved.state) === JSON.stringify(memory.store)) return null;
  return { ...memory, store: saved.state };
}
