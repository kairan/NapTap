import { fill, t, type MessageKey } from "@/naptap/i18n.ts";
import type { NapEditProblem, PlannedNight } from "@/naptap/domain/day-plan.ts";
import { formatRoutineMinutes, type RoutineField, type Span } from "@/naptap/domain/routine.ts";
import { formatClock } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";

const FIELD_LABEL: Record<RoutineField, MessageKey> = {
  wakeWindow: "routine.field.wakeWindow",
  napCount: "routine.field.napCount",
  napTotal: "routine.field.napTotal",
  nightSleep: "routine.field.nightSleep",
  totalSleep: "routine.field.totalSleep",
  nightFeedGap: "routine.field.nightFeedGap",
};

const PROBLEM: Record<"order" | "range", MessageKey> = {
  order: "routine.problem.order",
  range: "routine.problem.range",
};

export const ROUTINE_NOTES: readonly MessageKey[] = [
  "routine.note1",
  "routine.note2",
  "routine.note3",
  "routine.note4",
  "routine.note5",
  "routine.note6",
  "routine.note7",
];

export function fieldLabel(field: RoutineField, locale: Locale): string {
  return t(locale, FIELD_LABEL[field]);
}

export function problemLabel(
  problem: { field: RoutineField; kind: "order" | "range" },
  locale: Locale,
): string {
  return fill(t(locale, PROBLEM[problem.kind]), { field: fieldLabel(problem.field, locale) });
}

export const clockText = (ms: number) => formatClock(new Date(ms));
/** "1h15", as the figures under the plan write a length. */
export const lengthText = (ms: number) => formatRoutineMinutes(Math.round(ms / 60_000));

/** The night's window while it is due; once it has started, or with no nap to count from, its end. */
export function nightNote(night: PlannedNight, locale: Locale): string {
  if (night.window === null) return fill(t(locale, "plan.until"), { time: clockText(night.endMs) });
  if (night.window.startMs === night.window.endMs) {
    return fill(t(locale, "today.bedtimeAround"), { time: clockText(night.window.startMs) });
  }
  return fill(t(locale, "plan.between"), {
    from: clockText(night.window.startMs),
    to: clockText(night.window.endMs),
  });
}

/** What is left before the most nap time for the age, or how far past it the naps go. */
export function napLeftText(napMs: number, napTotal: Span | null, locale: Locale): string | null {
  if (napTotal === null) return null;
  const leftMs = napTotal.max * 60_000 - napMs;
  if (Math.round(leftMs / 60_000) === 0) return null;
  return leftMs > 0
    ? fill(t(locale, "plan.napLeft"), { time: lengthText(leftMs) })
    : fill(t(locale, "plan.napOver"), { time: lengthText(-leftMs) });
}

export function napProblemText(problem: NapEditProblem, wokeMs: number, locale: Locale): string {
  return fill(t(locale, `plan.problem.${problem}`), { time: clockText(wokeMs) });
}
