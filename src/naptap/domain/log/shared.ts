import type { BreastEntry, LogEntry, SleepEntry, SleepKind } from "../types.ts";

/** What a form hands `saveTimed` for a sleep or a feed. */
export type TimedInput = {
  note: string;
  startedAt: string;
  endedAt?: string;
  pauseMs?: number;
  /** A sleep's kind, when the parent chose one; left out, the stored one stays. */
  sleepKind?: SleepKind;
};

export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // An id, not a time: only a browser with no crypto.randomUUID reaches it.
  // eslint-disable-next-line no-restricted-syntax -- the clock as entropy for an id, never stored as a time
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function trimNote(note: string): string {
  return note.trim().slice(0, 3000);
}

export function trimName(value: string): string {
  return value.trim().slice(0, 80);
}

export function instantAt(at: string, now: Date): string {
  const parsed = Date.parse(at);
  if (Number.isNaN(parsed) || parsed > now.getTime()) return now.toISOString();
  return at;
}

/**
 * The time an edited instant is saved with. A time the form left as stored stays exactly as
 * stored, even when it is ahead of this clock (the assistant inbox allows a few minutes of
 * skew, and another device's clock may run ahead): saving a note is not a request to move it.
 * A time the parent changed is held to the same rule as a new one.
 */
export function editedInstantAt(stored: string, at: string, now: Date): string {
  return at === stored ? stored : instantAt(at, now);
}

export function isValidStart(
  startedAt: string,
  now: Date,
  endedAt: string | null,
): boolean {
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs) || startMs > now.getTime()) return false;
  if (endedAt !== null && startMs > Date.parse(endedAt)) return false;
  return true;
}

export function isValidEnd(endedAt: string, startedAt: string, now: Date): boolean {
  const endMs = Date.parse(endedAt);
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(endMs) || Number.isNaN(startMs)) return false;
  if (endMs > now.getTime()) return false;
  if (endMs < startMs) return false;
  return true;
}

export function nextIntervalTimes(
  entry: { startedAt: string; endedAt: string | null },
  input: { startedAt: string; endedAt?: string },
  now: Date,
): { startedAt: string; endedAt: string | null } {
  if (entry.endedAt === null) {
    return {
      startedAt: isValidStart(input.startedAt, now, null)
        ? input.startedAt
        : entry.startedAt,
      endedAt: null,
    };
  }
  const proposedEnd = input.endedAt ?? entry.endedAt;
  if (
    isValidStart(input.startedAt, now, proposedEnd) &&
    isValidEnd(proposedEnd, input.startedAt, now)
  ) {
    return { startedAt: input.startedAt, endedAt: proposedEnd };
  }
  if (isValidStart(input.startedAt, now, entry.endedAt)) {
    return { startedAt: input.startedAt, endedAt: entry.endedAt };
  }
  if (isValidEnd(proposedEnd, entry.startedAt, now)) {
    return { startedAt: entry.startedAt, endedAt: proposedEnd };
  }
  return { startedAt: entry.startedAt, endedAt: entry.endedAt };
}

// When a hand-edited log holds more than one open entry, the latest start is the one
// the now card shows, so it is also the one stop and quick-log act on.
export function latestOpen<T extends SleepEntry | BreastEntry>(
  entries: readonly LogEntry[],
  kind: T["kind"],
): T | null {
  let chosen: T | null = null;
  let chosenStartMs = -Infinity;
  for (const entry of entries) {
    if (entry.kind !== kind || entry.endedAt !== null) continue;
    const startedMs = Date.parse(entry.startedAt);
    if (chosen === null || startedMs > chosenStartMs) {
      chosen = entry as T;
      chosenStartMs = startedMs;
    }
  }
  return chosen;
}
