import type { BreastEntry, CustomEntry, LogEntry, SleepEntry } from "./types.ts";

export type TimerCustomEntry = Extract<CustomEntry, { mode: "timer" }>;

/** An entry with a start and an end (null while it runs): a sleep, a feed or a custom timer. */
export type TimedEntry = SleepEntry | BreastEntry | TimerCustomEntry;

/** Where an entry sits in time: one instant, or a span that is open while `endMs` is null. */
export type EntrySpan =
  | { shape: "instant"; atMs: number }
  | { shape: "span"; startMs: number; endMs: number | null };

export function isTimed(entry: LogEntry): entry is TimedEntry {
  switch (entry.kind) {
    case "sleep":
    case "breast":
      return true;
    case "custom":
      return entry.mode === "timer";
    case "medicine":
    case "diaper":
    case "health":
      return false;
  }
}

export function entrySpan(entry: LogEntry): EntrySpan {
  if (isTimed(entry)) {
    return {
      shape: "span",
      startMs: Date.parse(entry.startedAt),
      endMs: entry.endedAt === null ? null : Date.parse(entry.endedAt),
    };
  }
  return { shape: "instant", atMs: Date.parse(entry.at) };
}

/** When the entry began: an instant's time, or a span's start. */
export function entryStartMs(entry: LogEntry): number {
  const span = entrySpan(entry);
  return span.shape === "instant" ? span.atMs : span.startMs;
}

/** When the entry ended: an instant's time, a span's end, or `now` for a span still running. */
export function entryEndMs(entry: LogEntry, now: Date): number {
  const span = entrySpan(entry);
  if (span.shape === "instant") return span.atMs;
  return span.endMs ?? now.getTime();
}

/** A timer that is still running. */
export function isRunning(entry: LogEntry): entry is TimedEntry & { endedAt: null } {
  return isTimed(entry) && entry.endedAt === null;
}
