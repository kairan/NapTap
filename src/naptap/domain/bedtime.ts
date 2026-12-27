import { dayPlan } from "./day-plan.ts";
import { sleepKindOf } from "./log/sleep.ts";
import { routineFor, type RoutineAdjustment } from "./routine.ts";
import { startOfDay } from "./time.ts";
import type { LogEntry } from "./types.ts";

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

/**
 * Asked where the plan has no morning to count from: whether that is because the baby is in the
 * night's sleep, or up between two stretches of it. As in the plan, a sleep that began yesterday
 * and ran past midnight is the night, whatever its kind.
 */
function inTheNight(entries: readonly LogEntry[], now: Date): boolean {
  const nowMs = now.getTime();
  const todayMs = startOfDay(now).getTime();
  const hour = now.getHours();
  // The night there may be a waking in began after the last noon gone by.
  const lastNoonMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (hour < 12 ? 1 : 0), 12).getTime();
  const mayBeAWaking = hour < DAY_FROM_HOUR || hour >= 12;
  return entries.some((entry) => {
    if (entry.kind !== "sleep") return false;
    const startMs = Date.parse(entry.startedAt);
    if (startMs > nowMs) return false;
    const night = sleepKindOf(entry) === "night";
    const endMs = entry.endedAt === null ? Infinity : Date.parse(entry.endedAt);
    if (endMs > nowMs) return night || startMs < todayMs;
    return mayBeAWaking && startMs >= lastNoonMs && (night || (startMs < todayMs && endMs >= todayMs));
  });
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
