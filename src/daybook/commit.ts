import { emptyState } from "./storage.ts";
import type { DaybookState } from "./types.ts";

export type CommitResult = {
  state: DaybookState;
  saveError: boolean;
  saved: boolean;
};

export type DaybookMemory = {
  ready: boolean;
  recovered: boolean;
  store: DaybookState;
  saveError: boolean;
  showLegacyHint: boolean;
};

export const SERVER_SNAPSHOT: DaybookMemory = {
  ready: false,
  recovered: false,
  store: emptyState(),
  saveError: false,
  showLegacyHint: false,
};

export function commitState(
  state: DaybookState,
  recipe: (state: DaybookState) => DaybookState,
  save: (state: DaybookState) => boolean,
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

export function commitMemory(
  memory: DaybookMemory,
  recipe: (state: DaybookState) => DaybookState,
  save: (state: DaybookState) => boolean,
): { memory: DaybookMemory; ok: boolean } {
  const result = commitState(memory.store, recipe, save, memory.saveError);
  return {
    memory: {
      ...memory,
      store: result.state,
      saveError: result.saveError,
    },
    ok: result.saved,
  };
}

/**
 * Another tab saved the log: follow it, so this tab's next commit starts from the
 * saved state instead of overwriting it. A damaged save is not followed.
 */
export function adoptSavedState(
  memory: DaybookMemory,
  saved: { state: DaybookState; recovered: boolean },
): DaybookMemory | null {
  if (saved.recovered) return null;
  if (JSON.stringify(saved.state) === JSON.stringify(memory.store)) return null;
  return { ...memory, store: saved.state };
}
