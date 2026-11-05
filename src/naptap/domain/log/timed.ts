import type { LogState } from "../types.ts";
import { saveBreastTimes } from "./breast.ts";
import type { TimedInput } from "./shared.ts";
import { trimNote } from "./shared.ts";
import { saveSleepTimes } from "./sleep.ts";

export function saveTimed(
  state: LogState,
  id: string,
  input: TimedInput,
  now: Date,
): LogState {
  return {
    ...state,
    entries: state.entries.map((entry) => {
      if (entry.id !== id || (entry.kind !== "sleep" && entry.kind !== "breast")) {
        return entry;
      }
      const note = trimNote(input.note);
      return entry.kind === "sleep"
        ? saveSleepTimes(entry, input, note, now)
        : saveBreastTimes(entry, input, note, now);
    }),
  };
}
