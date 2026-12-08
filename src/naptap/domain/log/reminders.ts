import { changed, refused, unchanged, type Change } from "../change.ts";
import {
  isEmptyReminder,
  reminderProblem,
  sameTarget,
  type Reminder,
  type ReminderProblem,
  type ReminderTarget,
} from "../reminders.ts";
import type { LogState } from "../types.ts";

/**
 * Keeps the reminder of one type as the sheet left it: nothing set removes it. A type that is gone
 * (removed in another tab) cannot hold one.
 */
export function setReminder(
  state: LogState,
  target: ReminderTarget,
  input: Pick<Reminder, "afterMs" | "times">,
  at?: Date,
): Change<ReminderProblem | "log.invalid"> {
  if (target.kind === "custom" && !state.eventTypes.some((type) => type.id === target.typeId)) {
    return refused("log.invalid");
  }
  const times = [...input.times].sort();
  const current = state.reminders.find((reminder) => sameTarget(reminder.target, target));
  const sameTimes = current !== undefined && current.times.join() === times.join();
  const prevTimes = new Set(current?.times ?? []);
  const keptSince: Record<string, string> = {};
  for (const time of times) {
    if (current?.since && Object.hasOwn(current.since, time)) {
      keptSince[time] = current.since[time];
    } else if (!prevTimes.has(time) && at) {
      keptSince[time] = at.toISOString();
    }
  }
  const since = Object.keys(keptSince).length > 0 ? keptSince : undefined;
  const next: Reminder = {
    target,
    ...(input.afterMs === undefined ? {} : { afterMs: input.afterMs }),
    times,
    ...(since === undefined ? {} : { since }),
  };
  const problem = reminderProblem(next);
  if (problem !== null) return refused(problem);
  const others = state.reminders.filter((reminder) => !sameTarget(reminder.target, target));
  if (isEmptyReminder(next)) return current ? changed({ ...state, reminders: others }) : unchanged;
  if (current && current.afterMs === next.afterMs && sameTimes) return unchanged;
  return changed({ ...state, reminders: [...others, next] });
}
