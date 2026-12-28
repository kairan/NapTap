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
      /** When it ended, or now while it runs. */
      endMs: number;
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
  const midnightMs = dayEndMs(day);
  if (dayStartMs > nowMs) return [];
  const noonMs = new Date(day).setHours(12, 0, 0, 0);
  const nextNoonMs = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 12).getTime();
  const nextMidnightMs = dayEndMs(new Date(midnightMs));
  const endOf = (sleep: SleepEntry) => (sleep.endedAt === null ? nowMs : Date.parse(sleep.endedAt));

  const sleeps = sleepsOf(entries, nowMs);
  // A past day is read from its last instant, and today from now, so today wakes when the plan says.
  const seen = new Date(Math.min(nowMs, midnightMs - 1));
  const woke = wokeFrom(sleepsOf(sleeps, seen.getTime()), seen);
  const wakeMs = woke?.atMs ?? dayStartMs;

  // What began that day and ran to midnight was the night, whatever its kind and hour: the next
  // morning's wake-up is read the same way.
  const ranToMidnight = (sleep: SleepEntry) =>
    startOf(sleep) >= dayStartMs && startOf(sleep) < midnightMs && endOf(sleep) >= midnightMs;
  const isNight = (sleep: SleepEntry) => sleepKindOf(sleep) === "night" || ranToMidnight(sleep);
  const dayNaps = sleeps.filter(
    (sleep) => startOf(sleep) >= wakeMs && startOf(sleep) < midnightMs && !isNight(sleep),
  );
  const lastNap = dayNaps.at(-1);
  // The small hours of the next day go on with this night, unless they ran to a midnight of their own.
  const goesOn = (sleep: SleepEntry) =>
    startOf(sleep) < midnightMs || (startOf(sleep) < nextNoonMs && endOf(sleep) < nextMidnightMs);
  const evening = sleeps.filter(
    (sleep) =>
      ranToMidnight(sleep) ||
      (isNight(sleep) && startOf(sleep) >= Math.max(noonMs, wakeMs) && goesOn(sleep)),
  );
  // As in the plan, a stretch that was over before the last nap began was not the night after all.
  // It was slept, though, so it is told as one of the naps.
  const wasNap = (sleep: SleepEntry) =>
    lastNap !== undefined && sleep.endedAt !== null && endOf(sleep) <= startOf(lastNap);
  const night = evening.filter((sleep) => !wasNap(sleep));

  const slept: Extract<RoutineStep, { kind: "nap" | "night" }>[] = [...dayNaps, ...evening.filter(wasNap)].map(
    (nap) => ({
      kind: "nap",
      entryId: nap.id,
      startMs: startOf(nap),
      endMs: endOf(nap),
      sleepMs: sleepActiveMs(nap, now),
      running: nap.endedAt === null,
      awakeMs: null,
    }),
  );
  if (night.length > 0) {
    const startMs = startOf(night[0]);
    const endMs = Math.max(...night.map(endOf));
    slept.push({
      kind: "night",
      entryId: night[0].id,
      startMs,
      endMs,
      sleepMs: Math.max(0, endMs - startMs - awakeInNightMs(night, endMs)),
      running: night.some((sleep) => sleep.endedAt === null),
      awakeMs: null,
    });
  }
  // Sleeps logged by hand can overlap, so a night may begin before the last nap does.
  slept.sort((a, b) => a.startMs - b.startMs);

  const steps: RoutineStep[] = [];
  let asleepToMs = wakeMs;
  const add = (step: RoutineStep) => {
    const before = steps.at(-1);
    if (before) before.awakeMs = Math.max(0, step.startMs - asleepToMs);
    steps.push(step);
  };
  // Another sleep already going when that one ended: the baby was not up then.
  const asleepAtWake = slept.length > 0 && slept[0].startMs < wakeMs;
  if (woke && !asleepAtWake) add({ kind: "wake", entryId: woke.entryId, startMs: woke.atMs, awakeMs: null });
  for (const step of slept) {
    add(step);
    asleepToMs = Math.max(asleepToMs, step.endMs);
  }
  // Asked of the whole log: in the small hours the sleep running may be on no step.
  const asleep = sleeps.some((sleep) => sleep.endedAt === null);
  const awakeToday = nowMs < midnightMs && night.length === 0 && !asleep;
  if (steps.length > 0 && awakeToday) add({ kind: "now", startMs: nowMs, awakeMs: null });
  return steps;
}
