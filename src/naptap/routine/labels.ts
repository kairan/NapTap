import { fill, t, type MessageKey } from "@/naptap/i18n.ts";
import type { NapEditProblem } from "@/naptap/domain/day-plan.ts";
import {
  formatRoutineMinutes,
  type RoutineField,
  type Span,
  type WakeWindowPart,
} from "@/naptap/domain/routine.ts";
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

const WAKE_WINDOW_LABEL: Record<WakeWindowPart, MessageKey> = {
  min: "routine.window.first",
  max: "routine.window.others",
};

const PROBLEM: Record<"order" | "range", MessageKey> = {
  order: "routine.problem.order",
  range: "routine.problem.range",
};
const WAKE_WINDOW_PROBLEM: Record<"order" | "range", MessageKey> = {
  order: "routine.problem.windowOrder",
  range: "routine.problem.windowRange",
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

/** Primeira janela, Outras janelas. */
export function wakeWindowLabel(part: WakeWindowPart, locale: Locale): string {
  return t(locale, WAKE_WINDOW_LABEL[part]);
}

/** Both windows in one line, for the list of ages. */
export function wakeWindowsText(wakeWindow: Span, locale: Locale): string {
  return fill(t(locale, "routine.windows"), {
    first: formatRoutineMinutes(wakeWindow.min),
    others: formatRoutineMinutes(wakeWindow.max),
  });
}

export function problemLabel(
  problem: { field: RoutineField; kind: "order" | "range" },
  locale: Locale,
): string {
  if (problem.field === "wakeWindow") return t(locale, WAKE_WINDOW_PROBLEM[problem.kind]);
  return fill(t(locale, PROBLEM[problem.kind]), { field: fieldLabel(problem.field, locale) });
}

export const clockText = (ms: number) => formatClock(new Date(ms));
/** "1h15", as the figures under the plan write a length. */
export const lengthText = (ms: number) => formatRoutineMinutes(Math.round(ms / 60_000));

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
