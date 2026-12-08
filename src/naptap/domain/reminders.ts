import { fill, t } from "@/naptap/i18n.ts";
import { entryEndMs, isRunning } from "./entry-span.ts";
import { formatDuration, startOfDay } from "./time.ts";
import { isOneOf, type ActivityKind, type EventType, type LogEntry, type LogState, type Locale } from "./types.ts";

// Reminders (ADR 0012): per type, one "after the last one" and up to four daily clock times. The
// phone turns them into the upcoming notifications here, and the server only sends those at their
// time, so every rule about what is due lives in this file.

export const ACTIVITY_KINDS = ["sleep", "breast", "medicine", "diaper", "health"] as const satisfies readonly ActivityKind[];

export type ReminderTarget = { kind: ActivityKind } | { kind: "custom"; typeId: string };

export type Reminder = {
  target: ReminderTarget;
  /** Counted from the end of the type's newest entry (its time, for an instant). Whole minutes. */
  afterMs?: number;
  /** "HH:MM" on this phone's clock, in order, no repeats. */
  times: string[];
  /**
   * When each daily time was added (ISO instant keyed by "HH:MM"), so newly added past times wait
   * for tomorrow without silencing already-due times when another time is edited.
   */
  since?: Record<string, string>;
};

export type UpcomingNotification = {
  /** The instant to show it, in ms. */
  at: number;
  title: string;
  body: string;
  /** One per reminder rule: the phone shows a newer one in place of an older one with the same tag. */
  tag: string;
};

export const MINUTE_MS = 60_000;
export const AFTER_MIN_MS = 15 * MINUTE_MS;
export const AFTER_MAX_MS = 48 * 60 * MINUTE_MS;
export const MAX_DAILY_TIMES = 4;
/** How far ahead the list reaches: a phone that is not opened for longer stops getting daily ones. */
export const HORIZON_MS = 7 * 24 * 60 * MINUTE_MS;
/**
 * How far back the list reaches: the sender runs up to 15 minutes late, a run can be missed, and
 * the sender still sends a notification this late (LATE_MS in src/reminders/limits.ts is this).
 */
export const GRACE_MS = 60 * MINUTE_MS;
/** The server refuses a longer list (src/reminders/server). */
export const MAX_NOTIFICATIONS = 250;
export const MAX_TITLE = 80;
export const MAX_BODY = 200;

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isClockTime(value: unknown): value is string {
  return typeof value === "string" && CLOCK.test(value);
}

export function parseClockTime(value: string): { hour: number; minute: number } | null {
  const match = CLOCK.exec(value);
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function targetKey(target: ReminderTarget): string {
  return target.kind === "custom" ? `type:${target.typeId}` : target.kind;
}

export function sameTarget(a: ReminderTarget, b: ReminderTarget): boolean {
  return targetKey(a) === targetKey(b);
}

export type ReminderProblem = "reminder.problem.after" | "reminder.problem.times";

/** Why a reminder cannot be kept, or null. One rule for the sheet and the change. */
export function reminderProblem(reminder: Pick<Reminder, "afterMs" | "times">): ReminderProblem | null {
  const { afterMs, times } = reminder;
  if (afterMs !== undefined) {
    if (!Number.isInteger(afterMs) || afterMs % MINUTE_MS !== 0) return "reminder.problem.after";
    if (afterMs < AFTER_MIN_MS || afterMs > AFTER_MAX_MS) return "reminder.problem.after";
  }
  if (times.length > MAX_DAILY_TIMES || !times.every(isClockTime)) return "reminder.problem.times";
  if (new Set(times).size !== times.length) return "reminder.problem.times";
  return null;
}

/** A reminder with nothing set is no reminder. */
export function isEmptyReminder(reminder: Pick<Reminder, "afterMs" | "times">): boolean {
  return reminder.afterMs === undefined && reminder.times.length === 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseTarget(value: unknown, eventTypes: readonly EventType[]): ReminderTarget | null {
  if (!isRecord(value)) return null;
  if (isOneOf(ACTIVITY_KINDS, value.kind)) return { kind: value.kind };
  if (value.kind !== "custom" || typeof value.typeId !== "string") return null;
  const typeId = value.typeId;
  return eventTypes.some((type) => type.id === typeId) ? { kind: "custom", typeId } : null;
}

/**
 * The saved reminders, read like the rest of the log: one per type, for a type that still exists,
 * and only what the sheet could have saved. Anything else is dropped, not fitted.
 */
export function parseReminders(value: unknown, eventTypes: readonly EventType[]): Reminder[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const reminders: Reminder[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const target = parseTarget(item.target, eventTypes);
    if (!target || seen.has(targetKey(target))) continue;
    const afterMs = typeof item.afterMs === "number" ? item.afterMs : undefined;
    const rawTimes = Array.isArray(item.times) ? item.times : [];
    if (!rawTimes.every(isClockTime)) continue;
    const times = [...rawTimes].sort();
    let since: Record<string, string> | undefined;
    if (item.since !== undefined) {
      if (!isRecord(item.since)) continue;
      let badSince = false;
      for (const [key, val] of Object.entries(item.since)) {
        if (!isClockTime(key) || typeof val !== "string") {
          badSince = true;
          break;
        }
        const ms = Date.parse(val);
        if (!Number.isFinite(ms) || ms < 0) {
          badSince = true;
          break;
        }
      }
      if (badSince) continue;
      const kept: Record<string, string> = {};
      for (const time of times) {
        if (Object.hasOwn(item.since, time)) {
          kept[time] = item.since[time] as string;
        }
      }
      if (Object.keys(kept).length > 0) since = kept;
    }
    const reminder: Reminder = {
      target,
      ...(afterMs === undefined ? {} : { afterMs }),
      times,
      ...(since === undefined ? {} : { since }),
    };
    if (reminderProblem(reminder) !== null || isEmptyReminder(reminder)) continue;
    seen.add(targetKey(target));
    reminders.push(reminder);
  }
  return reminders;
}

/**
 * The reminders that still have a type when the types change wholesale (a restore, Start empty):
 * reminders are this phone's, like the language, so they stay, except for a custom type that is
 * gone.
 */
export function remindersForTypes(reminders: readonly Reminder[], eventTypes: readonly EventType[]): Reminder[] {
  return reminders.filter(({ target }) => target.kind !== "custom" || eventTypes.some((type) => type.id === target.typeId));
}

export function reminderFor(reminders: readonly Reminder[], target: ReminderTarget): Reminder | undefined {
  return reminders.find((reminder) => sameTarget(reminder.target, target));
}

function isOfTarget(entry: LogEntry, target: ReminderTarget): boolean {
  if (target.kind === "custom") return entry.kind === "custom" && entry.typeId === target.typeId;
  return entry.kind === target.kind;
}

function latestEntryState(
  entries: readonly LogEntry[],
  target: ReminderTarget,
  now: Date,
): { running: true } | { running: false; last: number | null } {
  let last: number | null = null;
  for (const entry of entries) {
    if (!isOfTarget(entry, target)) continue;
    if (isRunning(entry)) return { running: true };
    const end = entryEndMs(entry, now);
    if (last === null || end > last) last = end;
  }
  return { running: false, last };
}

/**
 * When the newest entry of the type ended (its time, for an instant), or null when there is none
 * or one is still running: a feed under way is not a feed to be reminded of.
 */
export function lastEndMs(entries: readonly LogEntry[], target: ReminderTarget, now: Date): number | null {
  const state = latestEntryState(entries, target, now);
  return state.running ? null : state.last;
}

/**
 * The latest due timestamp (in ms) for this reminder that has already passed without a newer entry
 * logged since (and with no timer of its type currently running), or null if nothing is due.
 */
export function dueReminderAt(reminder: Reminder, entries: readonly LogEntry[], now: Date): number | null {
  const nowMs = now.getTime();
  const state = latestEntryState(entries, reminder.target, now);
  if (state.running) return null;
  const { last } = state;
  let latest: number | null = null;
  if (reminder.afterMs !== undefined && last !== null) {
    const at = last + reminder.afterMs;
    if (at <= nowMs) latest = at;
  }
  if (reminder.times.length > 0) {
    const today = startOfDay(now);
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    for (const time of reminder.times) {
      const rawSince =
        reminder.since && Object.hasOwn(reminder.since, time) ? Date.parse(reminder.since[time]) : Number.NaN;
      // Ignore a future stamp (e.g. a phone clock that jumped back) so it cannot silence reminders ahead.
      const sinceMs = Number.isFinite(rawSince) && rawSince <= nowMs ? rawSince : null;
      const from = sinceMs !== null || last !== null ? yesterday : today;
      const floor = Math.max(last ?? -Infinity, sinceMs ?? -Infinity);
      for (const at of dailyInstants(time, from, now)) {
        if (at <= nowMs && at > floor && (latest === null || at > latest)) {
          latest = at;
        }
      }
    }
  }
  return latest;
}

export function targetName(target: ReminderTarget, eventTypes: readonly EventType[], locale: Locale): string | null {
  switch (target.kind) {
    case "sleep":
      return t(locale, "orb.sleep");
    case "breast":
      return t(locale, "orb.breast");
    case "medicine":
      return t(locale, "medicine.title");
    case "diaper":
      return t(locale, "diaper.title");
    case "health":
      return t(locale, "health.title");
    case "custom":
      return eventTypes.find((type) => type.id === target.typeId)?.name ?? null;
  }
}

/**
 * The instants a daily time falls on from the day of `from` to the day of `to`, read off the wall
 * clock of each day. A time the clock skips (the hour lost in spring) comes out as `Date` makes it:
 * as long after the gap as it was into it (01:30 in Lisbon on 2026-03-29 is 02:30).
 */
export function dailyInstants(time: string, from: Date, to: Date): number[] {
  const parts = parseClockTime(time);
  if (!parts) return [];
  const out: number[] = [];
  for (let day = startOfDay(from); day.getTime() <= to.getTime(); ) {
    out.push(new Date(day.getFullYear(), day.getMonth(), day.getDate(), parts.hour, parts.minute).getTime());
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  }
  return out;
}

function fit(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join("")}…`;
}

/**
 * What the server should send, from GRACE_MS ago to HORIZON_MS ahead, in time order and at most
 * MAX_NOTIFICATIONS. The titles carry the type's name and never the baby's name or a note.
 */
export function upcomingNotifications(state: Pick<LogState, "reminders" | "entries" | "eventTypes" | "locale">, now: Date): UpcomingNotification[] {
  const from = now.getTime() - GRACE_MS;
  const to = now.getTime() + HORIZON_MS;
  const inWindow = (at: number) => at >= from && at <= to;
  const out: UpcomingNotification[] = [];
  for (const reminder of state.reminders) {
    const name = targetName(reminder.target, state.eventTypes, state.locale);
    if (name === null) continue;
    const title = fit(name, MAX_TITLE);
    const key = targetKey(reminder.target);
    if (reminder.afterMs !== undefined) {
      const last = lastEndMs(state.entries, reminder.target, now);
      const at = last === null ? null : last + reminder.afterMs;
      if (at !== null && inWindow(at)) {
        const body = fill(t(state.locale, "reminder.body.after"), { duration: formatDuration(reminder.afterMs, state.locale) });
        out.push({ at, title, body: fit(body, MAX_BODY), tag: `after:${key}` });
      }
    }
    for (const time of reminder.times) {
      const body = fit(fill(t(state.locale, "reminder.body.daily"), { time }), MAX_BODY);
      for (const at of dailyInstants(time, new Date(from), new Date(to))) {
        if (inWindow(at)) out.push({ at, title, body, tag: `daily:${key}:${time}` });
      }
    }
  }
  out.sort((a, b) => a.at - b.at || a.tag.localeCompare(b.tag));
  return out.slice(0, MAX_NOTIFICATIONS);
}
