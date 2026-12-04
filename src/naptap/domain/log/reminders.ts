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
): Change<ReminderProblem | "log.invalid"> {
  if (target.kind === "custom" && !state.eventTypes.some((type) => type.id === target.typeId)) {
    return refused("log.invalid");
  }
  const times = [...input.times].sort();
  const next: Reminder = { target, ...(input.afterMs === undefined ? {} : { afterMs: input.afterMs }), times };
  const problem = reminderProblem(next);
  if (problem !== null) return refused(problem);
  const current = state.reminders.find((reminder) => sameTarget(reminder.target, target));
  const others = state.reminders.filter((reminder) => !sameTarget(reminder.target, target));
  if (isEmptyReminder(next)) return current ? changed({ ...state, reminders: others }) : unchanged;
  if (current && current.afterMs === next.afterMs && current.times.join() === next.times.join()) return unchanged;
  return changed({ ...state, reminders: [...others, next] });
}
