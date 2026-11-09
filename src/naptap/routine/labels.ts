import { fill, t, type MessageKey } from "@/naptap/i18n.ts";
import type { RoutineField } from "@/naptap/domain/routine.ts";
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
