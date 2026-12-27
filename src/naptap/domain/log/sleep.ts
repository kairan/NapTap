import { changed, refused, unchanged, type Change } from "../change.ts";
import type { LogState, SleepEntry, SleepKind } from "../types.ts";
import { openEntry } from "./open-entry.ts";
import { intervalProblem, isStoredNote, newId, typedSpanProblem } from "./shared.ts";

/** What the sleep's edit page saves. `endedAt` is left out while the sleep runs. */
export type SleepDraft = {
  note: string;
  startedAt: string;
  endedAt?: string;
  pauseMs: number;
  /** The kind, when the parent chose one; left out, the stored one stays. */
  sleepKind?: SleepKind;
};

export function openSleep(state: LogState): SleepEntry | null {
  return openEntry(state.entries, "sleep");
}

/** What a sleep from this start is when the parent has not said: a nap from 07:00 to 18:59. */
export function sleepKindFromStart(startedAt: string): SleepKind {
  const hour = new Date(startedAt).getHours();
  return hour >= 7 && hour <= 18 ? "nap" : "night";
}

/** The parent's choice, or the start hour's when they made none. */
export function sleepKindOf(entry: Pick<SleepEntry, "startedAt" | "sleepKind">): SleepKind {
  return entry.sleepKind ?? sleepKindFromStart(entry.startedAt);
}

/** Starting a sleep while one runs is nothing to do: the same tap twice. */
export function startSleep(state: LogState, now: Date, sleepKind?: SleepKind): Change {
  if (openSleep(state)) return unchanged;
  const entry: SleepEntry = {
    id: newId(),
    kind: "sleep",
    startedAt: now.toISOString(),
    endedAt: null,
    ...(sleepKind ? { sleepKind } : {}),
    note: "",
  };
  return changed({ ...state, entries: [...state.entries, entry] });
}

/** A sleep that already happened, as typed. One running now does not stop it: it is another sleep. */
export function createCompletedSleep(
  state: LogState,
  startedAt: string,
  endedAt: string,
  now: Date,
  note = "",
  sleepKind?: SleepKind,
): Change {
  if (!isStoredNote(note)) return refused("log.invalid");
  const problem = typedSpanProblem(startedAt, endedAt, now);
  if (problem) return refused(problem);
  const entry: SleepEntry = {
    id: newId(),
    kind: "sleep",
    startedAt,
    endedAt,
    ...(sleepKind ? { sleepKind } : {}),
    note,
  };
  return changed({ ...state, entries: [...state.entries, entry] });
}

/** Stopping a sleep that is stopped already (in another tab) is nothing to do. */
export function stopSleep(
  state: LogState,
  id: string,
  now: Date,
): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "sleep") return refused("log.entryGone");
  if (current.endedAt !== null) return unchanged;
  return changed({
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id ? { ...current, endedAt: now.toISOString() } : entry,
    ),
  });
}

/** How long the baby slept: start to end (or now), less the pause. */
export function sleepActiveMs(entry: SleepEntry, now: Date): number {
  const end = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
  return Math.max(0, end - Date.parse(entry.startedAt) - (entry.pausedMs ?? 0));
}

/** Takes a stopped sleep back up. The time it stood stopped becomes its pause. */
export function resumeSleep(state: LogState, id: string, now: Date): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "sleep") return refused("log.entryGone");
  if (current.endedAt === null) return unchanged;
  if (openSleep(state)) return refused("log.otherRunning");
  // The time it stood stopped, never less than none (a stop stamped ahead of this clock).
  const gapMs = Math.max(0, now.getTime() - Date.parse(current.endedAt));
  const resumed: SleepEntry = { ...current, endedAt: null, pausedMs: (current.pausedMs ?? 0) + gapMs };
  return changed({ ...state, entries: state.entries.map((entry) => (entry.id === id ? resumed : entry)) });
}

/**
 * Stores the edit page's times, pause, kind and note on a sleep, as given. A time it cannot hold
 * and a pause longer than the sleep are refused, never fitted.
 */
export function saveSleep(state: LogState, id: string, draft: SleepDraft, now: Date): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "sleep") return refused("log.entryGone");
  if (!isStoredNote(draft.note)) return refused("log.invalid");
  const endedAt = current.endedAt === null ? undefined : (draft.endedAt ?? current.endedAt);
  const problem = intervalProblem(current, draft.startedAt, endedAt, now.getTime());
  if (problem) return refused(problem);
  const spanMs = (endedAt === undefined ? now.getTime() : Date.parse(endedAt)) - Date.parse(draft.startedAt);
  if (!Number.isFinite(draft.pauseMs) || draft.pauseMs < 0) return refused("log.invalid");
  if (draft.pauseMs > spanMs) return refused("form.pauseTooLong");
  const saved: SleepEntry = {
    ...current,
    note: draft.note,
    startedAt: draft.startedAt,
    endedAt: endedAt ?? null,
  };
  if (draft.sleepKind) saved.sleepKind = draft.sleepKind;
  if (draft.pauseMs > 0) saved.pausedMs = draft.pauseMs;
  else delete saved.pausedMs;
  if (sameSleep(saved, current)) return unchanged;
  return changed({ ...state, entries: state.entries.map((entry) => (entry.id === id ? saved : entry)) });
}

function sameSleep(a: SleepEntry, b: SleepEntry): boolean {
  return (
    a.note === b.note &&
    a.startedAt === b.startedAt &&
    a.endedAt === b.endedAt &&
    (a.pausedMs ?? 0) === (b.pausedMs ?? 0) &&
    a.sleepKind === b.sleepKind
  );
}

/**
 * The other sleeps a sleep from `startedAt` to `endedAt` (null while open) would overlap, by start.
 * An open sleep runs to `now`. Touching spans (one ends where the next starts) do not overlap.
 * Overlap is allowed (the owner's decision of 5 November 2026); this is what the edit page warns about.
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
