import { minuteOfDay } from "./journal-layout.ts";
import { startOfDay } from "./time.ts";
import { nowState } from "./now-state.ts";
import { routineFor, type RoutineAdjustment } from "./routine.ts";
import type { LogEntry } from "./types.ts";

export type WakeWindowHint =
  | { kind: "yield" }
  | { kind: "needs-birth-date" }
  | {
      kind: "hint";
      elapsedMs: number;
      bandMinMs: number;
      bandMaxMs: number;
      place: "before" | "inside" | "after";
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

// The band is the wake window for the baby's age: the reference, or the parent's own figures for
// that age from Rotina.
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

  const elapsedMs = state.elapsedMs;
  const bandMinMs = routine.values.wakeWindow.min * 60_000;
  const bandMaxMs = routine.values.wakeWindow.max * 60_000;

  let place: "before" | "inside" | "after";
  if (elapsedMs < bandMinMs) {
    place = "before";
  } else if (elapsedMs > bandMaxMs) {
    place = "after";
  } else {
    place = "inside";
  }

  return { kind: "hint", elapsedMs, bandMinMs, bandMaxMs, place };
}

/** When the next sleep is due: the time the baby woke plus the wake window, as clock instants. */
export function nextSleepWindow(
  awakeSinceMs: number,
  hint: Extract<WakeWindowHint, { kind: "hint" }>,
): { startMs: number; endMs: number } {
  return { startMs: awakeSinceMs + hint.bandMinMs, endMs: awakeSinceMs + hint.bandMaxMs };
}

// The typical band as minutes of the day, for Hoje's day bar: from when the baby woke, plus the band's
// start and end. It is cut to the day the bar shows, and null when none of it falls on that day.
export function wakeBandMinutes(
  awakeSinceMs: number,
  hint: Extract<WakeWindowHint, { kind: "hint" }>,
  dayStartMs: number,
): { startMinute: number; endMinute: number } | null {
  // Wall-clock minutes, held to 0..1440 and never going back, so a DST day is not an hour out and
  // the end is not before the start. A band wholly inside the repeated hour's second pass is a
  // point on the track and draws nothing.
  const day = new Date(dayStartMs);
  const startMinute = minuteOfDay(awakeSinceMs + hint.bandMinMs, day);
  const endMinute = minuteOfDay(awakeSinceMs + hint.bandMaxMs, day);
  return endMinute > startMinute ? { startMinute, endMinute } : null;
}

/** The next sleep as Dia draws it: the window's instants, and its minutes on the day shown. */
export type DayNextSleep = {
  startMs: number;
  endMs: number;
  startMinute: number;
  endMinute: number;
  /** The window has gone by and the baby is still awake. */
  past: boolean;
};

/**
 * The window Hoje names as Próximo sono, placed on `day`: only while the baby is awake and has a
 * routine for their age, and only when some of the window falls on that day. A window of one
 * minute is a point, not nothing.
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
  const window = nextSleepWindow(Date.parse(state.since), hint);
  const dayStartMs = startOfDay(day).getTime();
  const nextDayStartMs = startOfDay(new Date(dayStartMs + 36 * 3_600_000)).getTime();
  if (window.endMs < dayStartMs || window.startMs >= nextDayStartMs) return null;
  const startMinute = minuteOfDay(window.startMs, day);
  return {
    ...window,
    startMinute,
    endMinute: Math.max(startMinute, minuteOfDay(window.endMs, day)),
    past: hint.place === "after",
  };
}
