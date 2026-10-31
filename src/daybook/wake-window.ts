import { startOfDay } from "../lib/time.ts";
import { minuteOfDay } from "./journal-layout.ts";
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

function ageMonths(birthDate: string | null, now: Date): number | null {
  if (!birthDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const birth = new Date(year, month - 1, day);
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return null;
  }
  const today = startOfDay(now);
  if (birth > today) return null;
  let months =
    (today.getFullYear() - birth.getFullYear()) * 12 + (today.getMonth() - birth.getMonth());
  if (today.getDate() < birth.getDate()) months -= 1;
  return Math.max(0, months);
}

// The typical time awake for the baby's age, in ms. The centre of the band the Início arc shows.
export function wakeWindowMs(birthDate: string | null, now: Date): number {
  const months = ageMonths(birthDate, now);
  if (months === null) return 2 * 60 * 60 * 1000;
  if (months < 1) return 45 * 60 * 1000;
  if (months < 2) return 60 * 60 * 1000;
  if (months < 3) return 75 * 60 * 1000;
  if (months < 4) return 90 * 60 * 1000;
  if (months < 6) return 2 * 60 * 60 * 1000;
  if (months < 8) return 150 * 60 * 1000;
  if (months < 12) return 3 * 60 * 60 * 1000;
  if (months < 18) return 4 * 60 * 60 * 1000;
  return 5 * 60 * 60 * 1000;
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
  // Wall-clock minutes, held to 0..1440 and never going back, so a DST day is not an hour out and
  // the end is not before the start. A band wholly inside the repeated hour's second pass is a
  // point on the track and draws nothing.
  const day = new Date(dayStartMs);
  const startMinute = minuteOfDay(awakeSinceMs + hint.bandMinMs, day);
  const endMinute = minuteOfDay(awakeSinceMs + hint.bandMaxMs, day);
  return endMinute > startMinute ? { startMinute, endMinute } : null;
}
