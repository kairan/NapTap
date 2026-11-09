import {
  ROUTINE_FIELDS,
  ROUTINE_REFERENCE,
  referenceAgeFrom,
  spanProblem,
  type RoutineAdjustment,
  type RoutineField,
  type Span,
} from "../routine.ts";
import type { LogState } from "../types.ts";

function sameSpan(a: Span | null | undefined, b: Span | null | undefined): boolean {
  return !!a && !!b && a.min === b.min && a.max === b.max;
}

function sameAdjustment(a: RoutineAdjustment | undefined, b: RoutineAdjustment | undefined) {
  if (!a || !b) return a === b;
  return ROUTINE_FIELDS.every((field) => (a[field] ? sameSpan(a[field], b[field]) : !b[field]));
}

/**
 * Keeps the parent's figures for one age. A field equal to the reference is not a change, so it
 * is left out, and an age with no change left has no adjustment. A span that cannot be kept
 * refuses the whole save: the state comes back unchanged.
 */
export function saveRoutineAge(
  state: LogState,
  fromMonth: number,
  draft: Partial<Record<RoutineField, Span>>,
): LogState {
  const row = referenceAgeFrom(fromMonth);
  if (!row) return state;
  const next: RoutineAdjustment = { fromMonth };
  for (const field of ROUTINE_FIELDS) {
    const span = draft[field];
    const reference = row.values[field];
    if (!span || reference === null) continue;
    if (spanProblem(field, span) !== null) return state;
    if (!sameSpan(span, reference)) next[field] = { min: span.min, max: span.max };
  }
  const changed = ROUTINE_FIELDS.some((field) => next[field]);
  const current = state.routine.find((item) => item.fromMonth === fromMonth);
  if (sameAdjustment(current, changed ? next : undefined)) return state;
  const others = state.routine.filter((item) => item.fromMonth !== fromMonth);
  const routine = changed ? [...others, next] : others;
  const order = (item: RoutineAdjustment) =>
    ROUTINE_REFERENCE.findIndex((reference) => reference.fromMonth === item.fromMonth);
  routine.sort((a, b) => order(a) - order(b));
  return { ...state, routine };
}
