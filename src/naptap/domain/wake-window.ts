import { minuteOfDay } from "./journal-layout.ts";
import { startOfDay } from "./time.ts";
import { nowState } from "./now-state.ts";
import { isFirstWindow } from "./day-plan.ts";
import { routineFor, wakeWindowMinutes, type RoutineAdjustment } from "./routine.ts";
import type { LogEntry } from "./types.ts";

export type WakeWindowHint =
  | { kind: "yield" }
  | { kind: "needs-birth-date" }
  | {
      kind: "hint";
      elapsedMs: number;
      /** How long this window is for the age: the day's first, or any other. */
      windowMs: number;
      past: boolean;
    };

// How long the baby was awake before an open sleep: from the end of the sleep
// before it to the open sleep's start. Null with no earlier finished sleep.
export function awakeBeforeSleepMs(
  entries: readonly LogEntry[],
  sleepStartedAt: string,
): number | null {
  const startMs = Date.parse(sleepStartedAt);
  let prevEndMs: number | null = null;
  for (const entry of entries) {
    if (entry.kind !== "sleep" || entry.endedAt === null) continue;
    const endMs = Date.parse(entry.endedAt);
    if (endMs > startMs) continue;
    if (prevEndMs === null || endMs > prevEndMs) prevEndMs = endMs;
  }
  return prevEndMs === null ? null : startMs - prevEndMs;
}

// The window is the one for the baby's age, the day's first or any other: the reference, or the
// parent's own figures for that age from Rotina.
export function wakeWindowHint(
  entries: readonly LogEntry[],
  birthDate: string | null,
  now: Date,
  adjustments: readonly RoutineAdjustment[] = [],
): WakeWindowHint {
  const state = nowState(entries, now);

  if (state.kind === "sleeping" || state.kind === "feeding") {
    return { kind: "yield" };
  }

  const routine = routineFor(birthDate, adjustments, now);
  if (routine === null) {
    return { kind: "needs-birth-date" };
  }

  if (state.kind === "neutral") {
    return { kind: "yield" };
  }

  const { elapsedMs } = state;
  const first = isFirstWindow(entries, Date.parse(state.since), now);
  const windowMs = wakeWindowMinutes(routine.values.wakeWindow, first) * 60_000;
  return { kind: "hint", elapsedMs, windowMs, past: elapsedMs > windowMs };
}

export type NextSleep = { atMs: number; past: boolean };

/** When the next sleep is due: the hour the baby woke plus the wake window. */
export function nextSleep(
  awakeSinceMs: number,
  hint: Extract<WakeWindowHint, { kind: "hint" }>,
): NextSleep {
  return { atMs: awakeSinceMs + hint.windowMs, past: hint.past };
}

// The wake window as minutes of the day, for Hoje's day bar: from when the baby woke to when the next
// sleep is due. It is cut to the day the bar shows, and null when none of it falls on that day.
export function wakeBandMinutes(
  awakeSinceMs: number,
  hint: Extract<WakeWindowHint, { kind: "hint" }>,
  dayStartMs: number,
): { startMinute: number; endMinute: number } | null {
  // Wall-clock minutes, held to 0..1440 and never going back, so a DST day is not an hour out and
  // the end is not before the start. A band wholly inside the repeated hour's second pass is a
  // point on the track and draws nothing.
  const day = new Date(dayStartMs);
  const startMinute = minuteOfDay(awakeSinceMs, day);
  const endMinute = minuteOfDay(awakeSinceMs + hint.windowMs, day);
  return endMinute > startMinute ? { startMinute, endMinute } : null;
}

/** The next sleep as Dia draws it: the instant, and its minute on the day shown. */
export type DayNextSleep = NextSleep & { minute: number };

/**
 * The hour Hoje names as Próximo sono, placed on `day`: only while the baby is awake and has a
 * routine for their age, and only when it falls on that day.
 */
export function nextSleepOnDay(
  entries: readonly LogEntry[],
  birthDate: string | null,
  adjustments: readonly RoutineAdjustment[],
  day: Date,
  now: Date,
): DayNextSleep | null {
  const state = nowState(entries, now);
  if (state.kind !== "awake") return null;
  const hint = wakeWindowHint(entries, birthDate, now, adjustments);
  if (hint.kind !== "hint") return null;
  const next = nextSleep(Date.parse(state.since), hint);
  if (startOfDay(new Date(next.atMs)).getTime() !== startOfDay(day).getTime()) return null;
  return { ...next, minute: minuteOfDay(next.atMs, day) };
}
