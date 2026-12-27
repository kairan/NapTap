import {
  ROUTINE_FIELDS,
  ROUTINE_REFERENCE,
  referenceAgeFrom,
  resolveAge,
  routineDraft,
  routineEditProblem,
  sameSpan,
  spanProblem,
  type RoutineAdjustment,
  type RoutineField,
  type Span,
} from "../routine.ts";
import { changed, refused, unchanged, type Change } from "../change.ts";
import type { LogState } from "../types.ts";

function sameAdjustment(a: RoutineAdjustment | undefined, b: RoutineAdjustment | undefined) {
  if (!a || !b) return a === b;
  return ROUTINE_FIELDS.every((field) => (a[field] ? sameSpan(a[field], b[field]) : !b[field]));
}

/**
 * Keeps the parent's figures for one age. A field equal to the reference is not a change, so it
 * is left out, and an age with no change left has no adjustment. A span that cannot be kept
 * refuses the whole save.
 */
export function saveRoutineAge(
  state: LogState,
  fromMonth: number,
  draft: Partial<Record<RoutineField, Span>>,
): Change {
  const row = referenceAgeFrom(fromMonth);
  if (!row) return refused("log.invalid");
  const next: RoutineAdjustment = { fromMonth };
  for (const field of ROUTINE_FIELDS) {
    const span = draft[field];
    const reference = row.values[field];
    if (!span || reference === null) continue;
    if (spanProblem(field, span) !== null) return refused("log.invalid");
    if (!sameSpan(span, reference)) next[field] = { min: span.min, max: span.max };
  }
  const adjusted = ROUTINE_FIELDS.some((field) => next[field]);
  const current = state.routine.find((item) => item.fromMonth === fromMonth);
  if (sameAdjustment(current, adjusted ? next : undefined)) return unchanged;
  const others = state.routine.filter((item) => item.fromMonth !== fromMonth);
  const routine = adjusted ? [...others, next] : others;
  const order = (item: RoutineAdjustment) =>
    ROUTINE_REFERENCE.findIndex((reference) => reference.fromMonth === item.fromMonth);
  routine.sort((a, b) => order(a) - order(b));
  return changed({ ...state, routine });
}

/**
 * The parent's edits from one sheet, over the figures the log holds now: a field the sheet did not
 * touch keeps what another tab may have saved since the sheet opened.
 */
export function applyRoutineEdits(
  state: LogState,
  fromMonth: number,
  edits: Partial<Record<RoutineField, Span>>,
): Change {
  const row = referenceAgeFrom(fromMonth);
  if (!row || routineEditProblem(row, edits)) return refused("log.invalid");
  return saveRoutineAge(state, fromMonth, { ...routineDraft(resolveAge(row, state.routine)), ...edits });
}

/** Whether the edits change any figure the log holds for the age, read from the figures. */
export function routineEditsChange(
  state: LogState,
  fromMonth: number,
  edits: Partial<Record<RoutineField, Span>>,
): boolean {
  const row = referenceAgeFrom(fromMonth);
  if (!row) return false;
  const current = resolveAge(row, state.routine).values;
  return ROUTINE_FIELDS.some((field) => {
    const span = edits[field];
    return span !== undefined && current[field] !== null && !sameSpan(span, current[field]);
  });
}
