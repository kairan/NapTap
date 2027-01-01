import { sleepActiveMs, sleepKindFromStart, sleepKindOf } from "./log/sleep.ts";
import {
  NAP_COUNT_MAX,
  routineFor,
  wakeWindowMinutes,
  type ResolvedRoutine,
  type RoutineValues,
  type Span,
} from "./routine.ts";
import { dayKey, startOfDay } from "./time.ts";
import type { LogEntry, LogState, SleepEntry, SleepKind } from "./types.ts";

const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;
// A planned time is a guide, so it reads in steps of five minutes. A logged one is kept as it is.
const STEP_MS = 5 * MINUTE_MS;
// A night sleep that ends before 05:00 is taken for a waking in the night. From 07:00 on, with no
// later one logged, it was the start of the day after all.
const MORNING_FROM_HOUR = 5;
const DAY_FROM_HOUR = 7;
// Up to the most naps for the age, a night longer than the longest for the age means the day still
// has a nap in it. Past that count the night must be this much longer: two short naps would
// otherwise send the baby to bed in the middle of the afternoon.
const LONG_NIGHT_SLACK_MIN = 90;

/** What the parent tried for a nap: when it starts, while it is still due, and how long it lasts. */
export type NapEdit = { startMs?: number; lengthMs?: number };
/**
 * The day the parent is trying out, by nap (0 is the day's first). It is not part of the log: only
 * Plano de hoje reads it, never the cloud copy or the reminders. A nap still due follows it, and a
 * running one follows its length; a nap that is over is as logged.
 */
export type DaySimulation = { day: string; naps: Readonly<Record<number, NapEdit>> };

export type PlannedNap = {
  state: "done" | "running" | "planned";
  /** The sleep in the log this nap is, or null while it is still due. */
  entryId: string | null;
  startMs: number;
  /** For a running nap, when it is due to end. */
  endMs: number;
  /** How long it is asleep, less a pause. */
  sleepMs: number;
  awakeBeforeMs: number;
  /** The parent changed this nap to see how the day would go. */
  tried: boolean;
};

export type PlannedNight = {
  started: boolean;
  /** A stretch of it is running. False while the baby is up in a night already begun. */
  asleep: boolean;
  /** The night's first stretch in the log, whose start is `startMs`, or null while it is still due. */
  entryId: string | null;
  startMs: number;
  /** The same clock time the baby woke today, tomorrow. */
  endMs: number;
  /**
   * Counted from the end of the last nap: a sleep from `opensMs` on is the night, a little early or
   * not. Null when no nap was logged or planned to count from, or the night has started.
   */
  window: { opensMs: number } | null;
  awakeBeforeMs: number;
};

export type DayPlan =
  /** No night sleep ended this morning, so there is no hour to count the day from. */
  | { kind: "no-wake" }
  | {
      kind: "plan";
      wakeMs: number;
      /** The night sleep in the log that ended at `wakeMs`. */
      wakeEntryId: string;
      naps: PlannedNap[];
      night: PlannedNight;
      totals: { napMs: number; nightMs: number; dayMs: number };
    };

const middle = (span: Span) => (span.min + span.max) / 2;
const roundStep = (ms: number) => Math.round(ms / STEP_MS) * STEP_MS;

/** An instant in steps of five minutes, never before the floor (now, or when the baby woke). */
function planned(ms: number, floorMs: number): number {
  const rounded = roundStep(ms);
  return rounded >= floorMs ? rounded : Math.ceil(floorMs / STEP_MS) * STEP_MS;
}

/**
 * When a running nap is due to end. An end tried is kept to the minute. One the clock has passed
 * moves on with it, as any planned hour does, until the nap would be due to end anyway.
 */
function runningEnd(dueMs: number, triedMs: number | null, nowMs: number): { endMs: number; tried: boolean } {
  if (triedMs !== null && triedMs >= nowMs) return { endMs: triedMs, tried: true };
  const tried = triedMs !== null && dueMs >= nowMs;
  return { endMs: planned(tried ? triedMs : dueMs, nowMs), tried };
}

const noonOf = (now: Date) => new Date(now).setHours(12, 0, 0, 0);

/** The nap count in the age's range whose day leaves a night closest to the age's night sleep. */
export function plannedNapCount(values: RoutineValues): number {
  if (values.napCount === null || values.napTotal === null) return 0;
  const awakeTarget = DAY_MINUTES - middle(values.nightSleep) - middle(values.napTotal);
  let best = values.napCount.min;
  let bestGap = Infinity;
  for (let count = values.napCount.min; count <= values.napCount.max; count += 1) {
    const awake =
      wakeWindowMinutes(values.wakeWindow, true) + count * wakeWindowMinutes(values.wakeWindow, false);
    const gap = Math.abs(awake - awakeTarget);
    if (gap < bestGap) {
      best = count;
      bestGap = gap;
    }
  }
  return best;
}

export function sleepsOf(entries: readonly LogEntry[], nowMs: number): SleepEntry[] {
  return entries
    .filter((entry): entry is SleepEntry => entry.kind === "sleep" && Date.parse(entry.startedAt) <= nowMs)
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
}

/** The night sleep that ended this morning, and when: the day is counted from there. */
export function wokeFrom(sleeps: SleepEntry[], now: Date): { entryId: string; atMs: number } | null {
  const nowMs = now.getTime();
  const today = startOfDay(now);
  const fromHour = now.getHours() >= DAY_FROM_HOUR ? 0 : MORNING_FROM_HOUR;
  const morning = new Date(today).setHours(fromHour, 0, 0, 0);
  const noon = noonOf(now);
  let woke: { entryId: string; atMs: number } | null = null;
  for (const sleep of sleeps) {
    const startMs = Date.parse(sleep.startedAt);
    // Whatever began yesterday and ended this morning was the night, also one that began before
    // 19:00 and so counts as a nap by its start hour.
    if (startMs >= noon || (startMs >= today.getTime() && sleepKindOf(sleep) !== "night")) continue;
    // Back asleep, or not up yet (also at a past hour inside a sleep since ended): the day has not
    // begun.
    if (sleep.endedAt === null) return null;
    const endMs = Date.parse(sleep.endedAt);
    if (endMs > nowMs) return null;
    if (endMs >= morning && (woke === null || endMs > woke.atMs)) woke = { entryId: sleep.id, atMs: endMs };
  }
  return woke;
}

/** Whether the baby awake since `sinceMs` is in the day's first window, counted as the plan does. */
export function isFirstWindow(entries: readonly LogEntry[], sinceMs: number, now: Date): boolean {
  return wokeFrom(sleepsOf(entries, now.getTime()), now)?.atMs === sinceMs;
}

/** The time awake logged since the night began: its pauses, and what lies between its stretches. */
export function awakeInNightMs(nightSleeps: readonly SleepEntry[], nowMs: number): number {
  let awakeMs = 0;
  let asleepToMs: number | null = null;
  for (const sleep of nightSleeps) {
    if (asleepToMs !== null) awakeMs += Math.max(0, Date.parse(sleep.startedAt) - asleepToMs);
    awakeMs += sleep.pausedMs ?? 0;
    asleepToMs = Math.max(asleepToMs ?? 0, sleep.endedAt === null ? nowMs : Date.parse(sleep.endedAt));
  }
  return asleepToMs === null ? 0 : awakeMs + Math.max(0, nowMs - asleepToMs);
}

/**
 * Today from when the baby woke: the naps logged, the ones still due, tonight's night sleep, and
 * what they add up to. What is logged is kept, and the rest is counted on from it with the figures
 * for the baby's age, so the plan moves as the day goes. A nap not over yet takes what the parent tried
 * for it.
 */
export function dayPlan(
  entries: readonly LogEntry[],
  routine: ResolvedRoutine,
  now: Date,
  simulation: DaySimulation | null = null,
): DayPlan {
  const { values } = routine;
  const nowMs = now.getTime();
  const sleeps = sleepsOf(entries, nowMs);
  const woke = wokeFrom(sleeps, now);
  if (woke === null) return { kind: "no-wake" };
  const wakeMs = woke.atMs;

  const target = plannedNapCount(values);
  const napMs =
    values.napTotal && target > 0
      ? Math.max(STEP_MS, roundStep((middle(values.napTotal) * MINUTE_MS) / target))
      : 0;

  const edits = simulation?.day === dayKey(now) ? simulation.naps : {};
  const naps: PlannedNap[] = [];
  let cursor = wakeMs;
  for (const sleep of sleeps) {
    const startMs = Date.parse(sleep.startedAt);
    if (startMs < wakeMs || sleepKindOf(sleep) !== "nap") continue;
    const running = sleep.endedAt === null;
    const pausedMs = sleep.pausedMs ?? 0;
    const asleepFromMs = startMs + pausedMs;
    const triedLengthMs = edits[naps.length]?.lengthMs;
    const triedEndMs = triedLengthMs === undefined ? null : asleepFromMs + triedLengthMs;
    const { endMs, tried } =
      sleep.endedAt === null
        ? runningEnd(asleepFromMs + napMs, triedEndMs, nowMs)
        : { endMs: Date.parse(sleep.endedAt), tried: false };
    naps.push({
      state: running ? "running" : "done",
      entryId: sleep.id,
      startMs,
      endMs,
      sleepMs: running ? endMs - startMs - pausedMs : sleepActiveMs(sleep, now),
      awakeBeforeMs: Math.max(0, startMs - cursor),
      tried,
    });
    cursor = Math.max(cursor, endMs);
  }

  // The night begins with its first stretch: a waking later on does not start it again. One that
  // was over before the last nap began was not the night after all. The two may overlap, as sleeps
  // logged by hand can.
  const nightFromMs = Math.max(noonOf(now), wakeMs);
  const lastNapMs = naps.at(-1)?.startMs ?? wakeMs;
  const nightSleeps = sleeps.filter(
    (sleep) =>
      sleepKindOf(sleep) === "night" &&
      Date.parse(sleep.startedAt) >= nightFromMs &&
      (sleep.endedAt === null || Date.parse(sleep.endedAt) > lastNapMs),
  );
  const nightEntry = nightSleeps.at(0);
  const wakeAgain = new Date(wakeMs);
  const nextWakeMs = wakeAgain.setDate(wakeAgain.getDate() + 1);
  // What the day still holds is weighed on a 24-hour day: the hour a clock change adds to the night
  // is not a reason for one more nap.
  const dayEndMs = wakeMs + DAY_MINUTES * MINUTE_MS;
  const firstWindowMs = wakeWindowMinutes(values.wakeWindow, true) * MINUTE_MS;
  const nextWindowMs = wakeWindowMinutes(values.wakeWindow, false) * MINUTE_MS;
  if (!nightEntry && napMs > 0) {
    const offNight = (startMs: number) =>
      Math.abs(dayEndMs - startMs - middle(values.nightSleep) * MINUTE_MS);
    const napCountMax = values.napCount?.max ?? 0;
    while (naps.length < NAP_COUNT_MAX) {
      const edit = edits[naps.length];
      const floorMs = Math.max(cursor, nowMs);
      const dueMs = cursor + (naps.length === 0 ? firstWindowMs : nextWindowMs);
      const overdue = dueMs < nowMs;
      // A start tried before the nap ahead of it grew past it no longer holds. One the clock has
      // passed moves on with it, as any planned hour does, until the nap would be due anyway.
      const heldMs = edit?.startMs !== undefined && edit.startMs >= cursor ? edit.startMs : null;
      const triedAhead = heldMs !== null && heldMs >= nowMs;
      const triedMs = triedAhead || !overdue ? heldMs : null;
      const dueStartMs = planned(dueMs, floorMs);
      const startMs = triedMs === null ? dueStartMs : triedAhead ? triedMs : planned(triedMs, floorMs);
      const sleepMs = edit?.lengthMs ?? napMs;
      const endMs = startMs + sleepMs;
      // Whether this nap leaves a night nearer the age's than going to bed without it. Asked of the
      // nap as it was due, so that trying another length does not take it out of the parent's hands.
      const nightWithoutMs = Math.max(cursor + nextWindowMs, nowMs);
      const helps = offNight(dueStartMs + napMs + nextWindowMs) < offNight(nightWithoutMs);
      // With no more left than the night the age sleeps, it is bedtime, not one more nap.
      const bedtime = dayEndMs - dueStartMs <= middle(values.nightSleep) * MINUTE_MS;
      const longNightMin = values.nightSleep.max + (naps.length < napCountMax ? 0 : LONG_NIGHT_SLACK_MIN);
      const wanted =
        triedAhead ||
        (naps.length < target
          ? (!overdue && !bedtime) || helps
          : helps && dayEndMs - nightWithoutMs > longNightMin * MINUTE_MS);
      if (!wanted) break;
      naps.push({
        state: "planned",
        entryId: null,
        startMs,
        endMs,
        sleepMs,
        awakeBeforeMs: startMs - cursor,
        tried: triedMs !== null || edit?.lengthMs !== undefined,
      });
      cursor = endMs;
    }
  }

  // From 13 months the reference gives no naps, so the night is what is left of the day, also after
  // a nap logged all the same: one wake window after a morning nap is the middle of the day.
  const fromNap = naps.length > 0 && target > 0;
  const nightStartMs = nightEntry
    ? Date.parse(nightEntry.startedAt)
    : planned(
        fromNap ? cursor + nextWindowMs : dayEndMs - middle(values.nightSleep) * MINUTE_MS,
        Math.max(cursor, nowMs),
      );
  // How early bed may be and still be the night: as far apart as the reference's two windows for the
  // age. Not the parent's own first window: a baby soon tired in the morning is not in the evening.
  const { min, max } = routine.age.values.wakeWindow;
  const earlyMs = (max - min) * MINUTE_MS;
  const night: PlannedNight = {
    started: nightEntry !== undefined,
    asleep: nightSleeps.some((sleep) => sleep.endedAt === null),
    entryId: nightEntry?.id ?? null,
    startMs: nightStartMs,
    endMs: nextWakeMs,
    window:
      fromNap && !nightEntry
        ? { opensMs: cursor + Math.max(0, nextWindowMs - earlyMs) }
        : null,
    awakeBeforeMs: Math.max(0, nightStartMs - cursor),
  };

  const napTotalMs = naps.reduce((sum, nap) => sum + nap.sleepMs, 0);
  const nightMs = Math.max(0, nextWakeMs - nightStartMs - awakeInNightMs(nightSleeps, nowMs));
  return {
    kind: "plan",
    wakeMs,
    wakeEntryId: woke.entryId,
    naps,
    night,
    totals: { napMs: napTotalMs, nightMs, dayMs: napTotalMs + nightMs },
  };
}

export type NapEditProblem = "before-wake" | "past" | "ended" | "empty" | "past-midnight";

/** Why a nap not over yet cannot be tried like this, or null when it can. A running one keeps its start. */
export function napEditProblem(
  nap: PlannedNap,
  edit: Required<NapEdit>,
  now: Date,
): NapEditProblem | null {
  const wokeMs = nap.startMs - nap.awakeBeforeMs;
  if (edit.lengthMs < MINUTE_MS) return "empty";
  const running = nap.state === "running";
  const pausedMs = nap.endMs - nap.startMs - nap.sleepMs;
  const endMs = (running ? nap.startMs + pausedMs : edit.startMs) + edit.lengthMs;
  if (running) {
    if (endMs < now.getTime()) return "ended";
  } else {
    if (edit.startMs < wokeMs) return "before-wake";
    if (edit.startMs < now.getTime()) return "past";
  }
  const midnight = startOfDay(now);
  midnight.setDate(midnight.getDate() + 1);
  if (endMs > midnight.getTime()) return "past-midnight";
  return null;
}

/** The day being tried, with one nap changed. What was tried on another day is dropped. */
export function tryNap(
  simulation: DaySimulation | null,
  index: number,
  edit: NapEdit,
  now: Date,
): DaySimulation {
  const day = dayKey(now);
  const naps = simulation?.day === day ? simulation.naps : {};
  return { day, naps: { ...naps, [index]: { ...naps[index], ...edit } } };
}

/**
 * What a sleep from `start` is when the parent has not said. No hour of the evening decides it: it
 * is a nap while the day still has one, up to the most for the age, and the night from a little
 * before the window after the last nap ends, or once no more is left until the baby wakes than the age sleeps at
 * night. A sleep that goes on with a night already begun is the night too.
 *
 * The start hour is asked only where there is nothing else to go by: before 07:00 until the first nap
 * can be due, with no age, or with no night logged to count the day from.
 */
export function newSleepKind(
  entries: readonly LogEntry[],
  routine: ResolvedRoutine | null,
  start: Date,
): SleepKind {
  const byHour = sleepKindFromStart(start.toISOString());
  if (routine === null) return byHour;
  const plan = dayPlan(entries, routine, start);
  if (plan.kind !== "plan") return byHour;
  const startMs = start.getTime();
  const { nightSleep, wakeWindow } = routine.values;
  // Asleep again this early goes on with the night, unless the baby has been up for a first window:
  // a newborn up at 05:30 naps at 06:00.
  if (start.getHours() < DAY_FROM_HOUR && startMs < plan.wakeMs + wakeWindowMinutes(wakeWindow, true) * MINUTE_MS) {
    return byHour;
  }
  if (plan.night.started) return "night";
  const leftMin = (plan.wakeMs - startMs) / MINUTE_MS + DAY_MINUTES;
  // Added to a past day that is short of naps, before a night already logged: it was one of them.
  // With the naps done, or no more left than the shortest night for the age, it is that night's
  // first stretch, as it would have been at the time.
  const done = plan.naps.filter((nap) => nap.state === "done").length;
  const nightFollows = entries.some(
    (entry) =>
      entry.kind === "sleep" &&
      Date.parse(entry.startedAt) > startMs &&
      Date.parse(entry.startedAt) < plan.night.endMs &&
      sleepKindOf(entry) === "night",
  );
  if (nightFollows && done < plannedNapCount(routine.values) && leftMin > nightSleep.min) return "nap";
  if (leftMin <= middle(nightSleep)) return "night";
  if (plan.naps.some((nap) => nap.state !== "done")) return "nap";
  // With no nap to count from, the night opens when the longest one for the age would fit.
  const opened = plan.night.window ? startMs >= plan.night.window.opensMs : leftMin <= nightSleep.max;
  return opened ? "night" : "nap";
}

/** `newSleepKind` on this log, for the baby's age and the parent's own figures on that day. */
export function kindOfNewSleep(
  state: Pick<LogState, "baby" | "entries" | "routine">,
  start: Date,
): SleepKind {
  return newSleepKind(state.entries, routineFor(state.baby.birthDate, state.routine, start), start);
}
