import type { LogState, SleepEntry } from "../types.ts";
import { isValidEnd, isValidStart, latestOpen, nextIntervalTimes, newId, trimNote } from "./shared.ts";
import type { TimedInput } from "./shared.ts";

export function openSleep(state: LogState): SleepEntry | null {
  return latestOpen<SleepEntry>(state.entries, "sleep");
}

export function startSleep(state: LogState, now: Date): LogState {
  if (openSleep(state)) return state;
  const entry: SleepEntry = {
    id: newId(),
    kind: "sleep",
    startedAt: now.toISOString(),
    endedAt: null,
    note: "",
  };
  return { ...state, entries: [...state.entries, entry] };
}

export function createCompletedSleep(
  state: LogState,
  startedAt: string,
  endedAt: string,
  now: Date,
  note = "",
): LogState {
  if (openSleep(state)) return state;
  if (!isValidStart(startedAt, now, endedAt)) return state;
  if (!isValidEnd(endedAt, startedAt, now)) return state;
  const entry: SleepEntry = {
    id: newId(),
    kind: "sleep",
    startedAt,
    endedAt,
    note: trimNote(note),
  };
  return { ...state, entries: [...state.entries, entry] };
}

export function stopSleep(
  state: LogState,
  id: string,
  now: Date,
): LogState {
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "sleep" && entry.endedAt === null
        ? { ...entry, endedAt: now.toISOString() }
        : entry,
    ),
  };
}

/** How long the baby slept: start to end (or now), less the pause. */
export function sleepActiveMs(entry: SleepEntry, now: Date): number {
  const end = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
  return Math.max(0, end - Date.parse(entry.startedAt) - (entry.pausedMs ?? 0));
}

/** Takes a stopped sleep back up. The time it stood stopped becomes its pause. */
export function resumeSleep(state: LogState, id: string, now: Date): LogState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "sleep" || current.endedAt === null) return state;
  if (openSleep(state)) return state;
  const gapMs = Math.max(0, now.getTime() - Date.parse(current.endedAt));
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "sleep"
        ? { ...entry, endedAt: null, pausedMs: (entry.pausedMs ?? 0) + gapMs }
        : entry,
    ),
  };
}

/** The sleep as `saveTimed` stores it: times the form got wrong keep the stored ones, the pause fits the span. */
export function saveSleepTimes(entry: SleepEntry, input: TimedInput, note: string, now: Date): SleepEntry {
  const times = nextIntervalTimes(entry, input, now);
  const endMs = times.endedAt ? Date.parse(times.endedAt) : now.getTime();
  const spanMs = Math.max(0, endMs - Date.parse(times.startedAt));
  const pausedMs = Math.max(0, Math.min(input.pauseMs ?? entry.pausedMs ?? 0, spanMs));
  const saved: SleepEntry = { ...entry, note, ...times };
  if (pausedMs > 0) saved.pausedMs = pausedMs;
  else delete saved.pausedMs;
  return saved;
}

/**
 * The other sleeps a sleep from `startedAt` to `endedAt` (null while open) would overlap, by start.
 * An open sleep runs to `now`. Touching spans (one ends where the next starts) do not overlap.
 * Overlap is allowed (PRODUCT.md, 5 November 2026); this is what the edit page warns about.
 */
export function overlappingSleeps(
  state: LogState,
  selfId: string | null,
  startedAt: string,
  endedAt: string | null,
  now: Date,
): SleepEntry[] {
  const start = Date.parse(startedAt);
  const end = endedAt === null ? now.getTime() : Date.parse(endedAt);
  if (Number.isNaN(start) || Number.isNaN(end)) return [];
  return state.entries
    .filter((other): other is SleepEntry => other.kind === "sleep" && other.id !== selfId)
    .filter((other) => {
      const otherStart = Date.parse(other.startedAt);
      const otherEnd = other.endedAt === null ? now.getTime() : Date.parse(other.endedAt);
      return otherStart < end && start < otherEnd;
    })
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
}
