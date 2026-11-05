import type { LogState } from "../types.ts";

export function deleteEntry(state: LogState, id: string): LogState {
  return {
    ...state,
    entries: state.entries.filter((entry) => entry.id !== id),
  };
}
