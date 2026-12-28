import { awakeInNightMs, sleepsOf, wokeFrom } from "./day-plan.ts";
import { dayEndMs } from "./journal-layout.ts";
import { sleepActiveMs, sleepKindOf } from "./log/sleep.ts";
import { startOfDay } from "./time.ts";
import type { LogEntry, SleepEntry } from "./types.ts";

export type RoutineStep = (
  /** The night sleep in the log that ended then. */
  | { kind: "wake"; entryId: string; startMs: number }
  | {
      kind: "nap" | "night";
      /** The sleep in the log; for the night, its first stretch. */
      entryId: string;
      startMs: number;
      /** How long it is asleep, less its pauses and the wakings in the night: so far, while it runs. */
      sleepMs: number;
      running: boolean;
    }
  /** The clock, on today, while the baby is awake. */
  | { kind: "now"; startMs: number }
) & {
  /** Time awake from here to the next step; null on the last one. */
  awakeMs: number | null;
};

const startOf = (sleep: SleepEntry) => Date.parse(sleep.startedAt);

/**
 * How `day` went, from the log alone: the wake-up, each nap, and the night that began that evening,
 * counted whole, past midnight. Nothing is planned here, so it needs no age: what today still holds
 * is Plano de hoje's (ADR 0013). A day with no sleep to tell has no steps.
 */
export function dayRoutine(entries: readonly LogEntry[], day: Date, now: Date): RoutineStep[] {
  const nowMs = now.getTime();
  const dayStartMs = startOfDay(day).getTime();
  const endMs = dayEndMs(day);
  if (dayStartMs > nowMs) return [];
  const noonMs = new Date(day).setHours(12, 0, 0, 0);
  const nextNoonMs = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 12).getTime();
  const endOf = (sleep: SleepEntry) => (sleep.endedAt === null ? nowMs : Date.parse(sleep.endedAt));

  const sleeps = sleepsOf(entries, nowMs);
  // A past day is read from its last instant, and today from now, so today wakes when the plan says.
  const seen = new Date(Math.min(nowMs, endMs - 1));
  const woke = wokeFrom(sleepsOf(sleeps, seen.getTime()), seen);
  const fromMs = woke?.atMs ?? dayStartMs;

  // What began that day and ran past midnight was the night, whatever its kind: the next morning's
  // wake-up is read the same way.
  const isNight = (sleep: SleepEntry) =>
    sleepKindOf(sleep) === "night" || (startOf(sleep) < endMs && endOf(sleep) > endMs);
  const naps = sleeps.filter((sleep) => startOf(sleep) >= fromMs && startOf(sleep) < endMs && !isNight(sleep));
  // As in the plan, a stretch that was over before the last nap began was not the night after all.
  const lastNap = naps.at(-1);
  const lastNapMs = lastNap ? startOf(lastNap) : fromMs;
  const night = sleeps.filter(
    (sleep) =>
      isNight(sleep) &&
      startOf(sleep) >= Math.max(noonMs, fromMs) &&
      startOf(sleep) < nextNoonMs &&
      (sleep.endedAt === null || endOf(sleep) > lastNapMs),
  );

  const steps: RoutineStep[] = [];
  let asleepToMs = fromMs;
  const add = (step: RoutineStep) => {
    const before = steps.at(-1);
    if (before) before.awakeMs = Math.max(0, step.startMs - asleepToMs);
    steps.push(step);
  };
  if (woke) add({ kind: "wake", entryId: woke.entryId, startMs: woke.atMs, awakeMs: null });
  for (const nap of naps) {
    add({
      kind: "nap",
      entryId: nap.id,
      startMs: startOf(nap),
      sleepMs: sleepActiveMs(nap, now),
      running: nap.endedAt === null,
      awakeMs: null,
    });
    asleepToMs = Math.max(asleepToMs, endOf(nap));
  }
  if (night.length > 0) {
    const startMs = startOf(night[0]);
    const nightEndMs = Math.max(...night.map(endOf));
    add({
      kind: "night",
      entryId: night[0].id,
      startMs,
      sleepMs: Math.max(0, nightEndMs - startMs - awakeInNightMs(night, nightEndMs)),
      running: night.some((sleep) => sleep.endedAt === null),
      awakeMs: null,
    });
  } else if (steps.length > 0 && nowMs < endMs && !naps.some((nap) => nap.endedAt === null)) {
    add({ kind: "now", startMs: nowMs, awakeMs: null });
  }
  return steps;
}
