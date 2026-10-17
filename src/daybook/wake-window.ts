import { wakeWindowMs } from "@/lib/clock";
import { nowState } from "./now-state.ts";
import type { DaybookEntry } from "./types.ts";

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
  entries: readonly DaybookEntry[],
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

const FIFTEEN_MIN_MS = 15 * 60 * 1000;

export function wakeWindowHint(
  entries: readonly DaybookEntry[],
  birthDate: string | null,
  now: Date,
): WakeWindowHint {
  const state = nowState(entries, now);

  if (state.kind === "sleeping" || state.kind === "feeding") {
    return { kind: "yield" };
  }

  if (birthDate === null || birthDate === "") {
    return { kind: "needs-birth-date" };
  }

  if (state.kind === "neutral") {
    return { kind: "yield" };
  }

  const elapsedMs = state.elapsedMs;
  const center = wakeWindowMs(birthDate, now);
  const bandMinMs = Math.max(0, center - FIFTEEN_MIN_MS);
  const bandMaxMs = center + FIFTEEN_MIN_MS;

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

// The typical band as minutes of the day, for the arc: from when the baby woke, plus the band's
// start and end. It is cut to the day the arc shows, and null when none of it falls on that day.
export function wakeBandMinutes(
  awakeSinceMs: number,
  hint: Extract<WakeWindowHint, { kind: "hint" }>,
  dayStartMs: number,
): { startMinute: number; endMinute: number } | null {
  const toMinute = (ms: number) => (ms - dayStartMs) / 60_000;
  const startMinute = Math.max(0, toMinute(awakeSinceMs + hint.bandMinMs));
  const endMinute = Math.min(1440, toMinute(awakeSinceMs + hint.bandMaxMs));
  return endMinute > startMinute ? { startMinute, endMinute } : null;
}
