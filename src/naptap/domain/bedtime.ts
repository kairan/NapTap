import { dayPlan } from "./day-plan.ts";
import { sleepKindOf } from "./log/sleep.ts";
import { routineFor, type RoutineAdjustment } from "./routine.ts";
import { startOfDay } from "./time.ts";
import type { LogEntry, SleepEntry } from "./types.ts";

/**
 * Entrada sono noturno: when tonight's night sleep is due to start.
 * - `forecast`: the night's hour in Rotina's Plano de hoje, with the naps still due counted in, and
 *   its window (null where the plan has none: the ages with no naps). `past` once the window has
 *   gone by and no night has started; the hour then moves on with the clock, as in the plan.
 * - `started`: the night's sleep has begun, also while a waking in the night goes on.
 * - `no-wake`: no night sleep ended this morning, so the plan has no hour to count the day from.
 * - `needs-birth-date`: no routine without the baby's age.
 */
export type Bedtime =
  | { kind: "forecast"; startMs: number; window: { startMs: number; endMs: number } | null; past: boolean }
  | { kind: "started" }
  | { kind: "no-wake" }
  | { kind: "needs-birth-date" };

// Until this hour a baby awake with no morning logged is up in the night, not up for the day.
const DAY_FROM_HOUR = 7;

/** Whether the night that began yesterday evening is still going: asleep in it, or up between stretches. */
function inTheNight(entries: readonly LogEntry[], now: Date): boolean {
  const nowMs = now.getTime();
  let last: SleepEntry | null = null;
  for (const entry of entries) {
    if (entry.kind !== "sleep" || Date.parse(entry.startedAt) > nowMs) continue;
    if (last === null || Date.parse(entry.startedAt) > Date.parse(last.startedAt)) last = entry;
  }
  if (last === null) return false;
  const today = startOfDay(now);
  const night = sleepKindOf(last) === "night";
  if (last.endedAt === null) return night || Date.parse(last.startedAt) < today.getTime();
  const lastNoon = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, 12).getTime();
  return night && now.getHours() < DAY_FROM_HOUR && Date.parse(last.startedAt) >= lastNoon;
}

/** The plan as the log has it: a day tried out in Rotina stays there (ADR 0013). */
export function bedtime(
  entries: readonly LogEntry[],
  birthDate: string | null,
  adjustments: readonly RoutineAdjustment[],
  now: Date,
): Bedtime {
  const routine = routineFor(birthDate, adjustments, now);
  if (routine === null) return { kind: "needs-birth-date" };
  const plan = dayPlan(entries, routine, now);
  if (plan.kind === "no-wake") return { kind: inTheNight(entries, now) ? "started" : "no-wake" };
  const { night } = plan;
  if (night.started) return { kind: "started" };
  return {
    kind: "forecast",
    startMs: night.startMs,
    window: night.window,
    past: night.window !== null && now.getTime() > night.window.endMs,
  };
}
