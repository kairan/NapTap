import { MINUTE_MS, type Reminder, type ReminderTarget } from "@/naptap/domain/reminders.ts";
import type { EventType } from "@/naptap/domain/types.ts";

/** Starting duration when a parent switches "After the last one" on for a type that had none. */
export const DEFAULT_AFTER_MS = 3 * 60 * MINUTE_MS;

const SUGGESTED_TIMES = ["08:00", "20:00", "12:00", "16:00", "09:00", "21:00", "10:00", "14:00"];

export type ReminderDraft = {
  afterOn: boolean;
  afterMs: number;
  times: string[];
};

export function initialReminderDraft(saved: Reminder | undefined): ReminderDraft {
  return {
    afterOn: saved?.afterMs !== undefined,
    afterMs: saved?.afterMs ?? DEFAULT_AFTER_MS,
    times: saved ? [...saved.times] : [],
  };
}

export function draftToInput(draft: ReminderDraft): Pick<Reminder, "afterMs" | "times"> {
  return {
    ...(draft.afterOn ? { afterMs: draft.afterMs } : {}),
    times: draft.times,
  };
}

/** Whether the form differs from what the log holds (order of daily times does not matter). */
export function isReminderDirty(saved: Reminder | undefined, draft: ReminderDraft): boolean {
  const nextAfter = draft.afterOn ? draft.afterMs : undefined;
  const savedAfter = saved?.afterMs;
  if (nextAfter !== savedAfter) return true;
  const nextTimes = [...draft.times].sort();
  const savedTimes = saved ? [...saved.times].sort() : [];
  if (nextTimes.length !== savedTimes.length) return true;
  return nextTimes.some((time, index) => time !== savedTimes[index]);
}

/** A sensible default daily time that is not already in the list. */
export function nextDailyTime(existing: readonly string[]): string {
  const taken = new Set(existing);
  for (const candidate of SUGGESTED_TIMES) {
    if (!taken.has(candidate)) return candidate;
  }
  for (let hour = 0; hour < 24; hour += 1) {
    const candidate = `${String(hour).padStart(2, "0")}:00`;
    if (!taken.has(candidate)) return candidate;
  }
  return "08:00";
}

export function parseClockParts(time: string): { hour: number; minute: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return { hour: 8, minute: 0 };
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function formatClockParts(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Timer types count "after the last one" from when the entry ended, not while it is running. */
export function isTimerTarget(target: ReminderTarget, eventTypes: readonly EventType[]): boolean {
  if (target.kind === "sleep" || target.kind === "breast") return true;
  if (target.kind !== "custom") return false;
  return eventTypes.find((type) => type.id === target.typeId)?.timed === true;
}
