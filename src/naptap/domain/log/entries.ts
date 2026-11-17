import { changed, unchanged, type Change } from "../change.ts";
import type { LogState } from "../types.ts";

/** Removing an entry that is already gone (in another tab) is nothing to do. */
export function deleteEntry(state: LogState, id: string): Change {
  if (!state.entries.some((entry) => entry.id === id)) return unchanged;
  return changed({ ...state, entries: state.entries.filter((entry) => entry.id !== id) });
}
