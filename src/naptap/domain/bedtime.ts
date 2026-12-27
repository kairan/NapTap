import type { DayPlan } from "./day-plan.ts";
import { sleepKindOf } from "./log/sleep.ts";
import { startOfDay } from "./time.ts";
import type { LogEntry } from "./types.ts";

/**
 * Entrada sono noturno, for when there is no Plano de hoje to give the night's hour:
 * - `started`: the night's sleep has begun, also while a waking in the night goes on.
 * - `no-wake`: no night sleep ended this morning, so the plan has no hour to count the day from.
 * - `needs-birth-date`: no routine without the baby's age.
 */
export type Bedtime = { kind: "started" } | { kind: "no-wake" } | { kind: "needs-birth-date" };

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

/** What stands in for the plan (null without a birth date), or null when there is one to show. */
export function bedtime(entries: readonly LogEntry[], plan: DayPlan | null, now: Date): Bedtime | null {
  if (plan === null) return { kind: "needs-birth-date" };
  if (plan.kind === "plan") return null;
  return { kind: inTheNight(entries, now) ? "started" : "no-wake" };
}
