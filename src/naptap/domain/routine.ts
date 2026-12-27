import type { Locale } from "./types.ts";
import { startOfDay } from "./time.ts";

/**
 * A range in whole minutes, or a count of naps, from min to max. The wake window is the exception:
 * two lengths kept in the shape it was first saved in. `min` is the day's first window, always the
 * shortest, and `max` every other one (ADR 0010).
 */
export type Span = { min: number; max: number };

export const ROUTINE_FIELDS = [
  "wakeWindow",
  "napCount",
  "napTotal",
  "nightSleep",
  "totalSleep",
  "nightFeedGap",
] as const;
export type RoutineField = (typeof ROUTINE_FIELDS)[number];

/** Every age has its wake windows and night figures; naps are null from 13 months, as in the sheet. */
export type RoutineValues = {
  wakeWindow: Span;
  napCount: Span | null;
  napTotal: Span | null;
  nightSleep: Span;
  totalSleep: Span;
  nightFeedGap: Span;
};

/** One age of the reference: from `fromMonth` up to, not including, `toMonth` (null: and older). */
export type RoutineAge = {
  fromMonth: number;
  toMonth: number | null;
  values: RoutineValues;
};

/** What the parent changed for one age. Only the changed fields are kept. */
export type RoutineAdjustment = { fromMonth: number } & Partial<Record<RoutineField, Span>>;

/** The routine for the baby's age right now: the reference with the parent's changes on top. */
export type ResolvedRoutine = {
  age: RoutineAge;
  values: RoutineValues;
  adjusted: ReadonlySet<RoutineField>;
};

const H = 60;

function age(
  fromMonth: number,
  toMonth: number | null,
  wakeWindow: [number, number],
  naps: [number, number, number, number] | null,
  nightSleep: [number, number],
  totalSleep: [number, number],
  nightFeedGap: [number, number],
): RoutineAge {
  const span = ([min, max]: [number, number]): Span => ({ min, max });
  return {
    fromMonth,
    toMonth,
    values: {
      wakeWindow: span(wakeWindow),
      napCount: naps ? span([naps[0], naps[1]]) : null,
      napTotal: naps ? span([naps[2], naps[3]]) : null,
      nightSleep: span(nightSleep),
      totalSleep: span(totalSleep),
      nightFeedGap: span(nightFeedGap),
    },
  };
}

// The parent's reference sheet (sleep routine by age), in minutes. Ages whose figures were the
// same are one row: 9 to 13 months covers the sheet's 9–10, 10–11 and 12 months, and the month
// between 11 and 12 the sheet skips. The sheet gives no naps from 12–14 months on.
export const ROUTINE_REFERENCE: readonly RoutineAge[] = [
  age(0, 1, [30, 60], [4, 6, 6 * H, 9 * H], [8 * H, 9 * H], [14 * H, 17 * H], [3 * H, 3 * H]),
  age(1, 2, [60, 90], [4, 6, 5 * H, 7 * H], [8 * H, 10 * H], [14 * H, 17 * H], [4 * H, 5 * H]),
  age(2, 3, [75, 120], [4, 6, 4 * H, 6 * H], [9 * H, 11 * H], [14 * H, 16 * H], [6 * H, 6 * H]),
  age(3, 4, [90, 120], [4, 5, 3 * H, 5 * H], [10 * H, 12 * H], [13 * H, 16 * H], [7 * H, 7 * H]),
  age(4, 5, [120, 150], [3, 4, 150, 270], [10 * H, 12 * H], [12 * H, 15 * H], [8 * H, 8 * H]),
  age(5, 6, [120, 165], [2, 3, 150, 210], [630, 12 * H], [12 * H, 15 * H], [9 * H, 9 * H]),
  age(6, 7, [135, 165], [2, 3, 150, 210], [630, 12 * H], [12 * H, 15 * H], [10 * H, 12 * H]),
  age(7, 8, [165, 210], [2, 3, 150, 210], [630, 12 * H], [12 * H, 15 * H], [10 * H, 12 * H]),
  age(8, 9, [165, 210], [2, 2, 2 * H, 3 * H], [11 * H, 12 * H], [12 * H, 14 * H], [10 * H, 12 * H]),
  age(9, 13, [180, 225], [2, 2, 2 * H, 3 * H], [11 * H, 12 * H], [12 * H, 14 * H], [10 * H, 12 * H]),
  age(13, 15, [195, 240], null, [11 * H, 12 * H], [12 * H, 14 * H], [10 * H, 12 * H]),
  age(15, 16, [240, 280], null, [11 * H, 12 * H], [12 * H, 14 * H], [10 * H, 12 * H]),
  age(16, 24, [315, 345], null, [11 * H, 12 * H], [12 * H, 14 * H], [10 * H, 12 * H]),
  age(24, null, [6 * H, 6 * H], null, [11 * H, 12 * H], [12 * H, 14 * H], [10 * H, 12 * H]),
];

/** The highest a duration wheel goes: 23h 59min. */
export const SPAN_MAX_MINUTES = 23 * 60 + 59;
/** The highest a nap count goes. */
export const NAP_COUNT_MAX = 10;

export function isCountField(field: RoutineField): boolean {
  return field === "napCount";
}

export type WakeWindowPart = keyof Span;
/** The two wake windows, in the order the day has them. */
export const WAKE_WINDOW_PARTS = ["min", "max"] as const satisfies readonly WakeWindowPart[];

/** How long the baby is awake before the day's first sleep, or before any other, in minutes. */
export function wakeWindowMinutes(wakeWindow: Span, first: boolean): number {
  return first ? wakeWindow.min : wakeWindow.max;
}

/** Whole completed months since the birth date, or null without a valid one in the past. */
export function ageInMonths(birthDate: string | null, now: Date): number | null {
  if (!birthDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const birth = new Date(year, month - 1, day);
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return null;
  }
  const today = startOfDay(now);
  if (birth > today) return null;
  let months =
    (today.getFullYear() - birth.getFullYear()) * 12 + (today.getMonth() - birth.getMonth());
  if (today.getDate() < birth.getDate()) months -= 1;
  return Math.max(0, months);
}

export function sameSpan(a: Span | null | undefined, b: Span | null | undefined): boolean {
  return !!a && !!b && a.min === b.min && a.max === b.max;
}

export function referenceAge(months: number): RoutineAge {
  let found = ROUTINE_REFERENCE[0];
  for (const row of ROUTINE_REFERENCE) {
    if (months >= row.fromMonth) found = row;
  }
  return found;
}

export function referenceAgeFrom(fromMonth: number): RoutineAge | null {
  return ROUTINE_REFERENCE.find((row) => row.fromMonth === fromMonth) ?? null;
}

/** One age with the parent's changes on top of the reference. */
export function resolveAge(
  row: RoutineAge,
  adjustments: readonly RoutineAdjustment[],
): ResolvedRoutine {
  const adjustment = adjustments.find((item) => item.fromMonth === row.fromMonth);
  const values = { ...row.values };
  const adjusted = new Set<RoutineField>();
  if (adjustment) {
    for (const field of ROUTINE_FIELDS) {
      const span = adjustment[field];
      const reference = row.values[field];
      if (span && reference !== null && !sameSpan(span, reference)) {
        values[field] = span;
        adjusted.add(field);
      }
    }
  }
  return { age: row, values, adjusted };
}

/** Whether the parent changed this one of the two wake windows: they are saved together. */
export function wakeWindowAdjusted(routine: ResolvedRoutine, part: WakeWindowPart): boolean {
  return routine.values.wakeWindow[part] !== routine.age.values.wakeWindow[part];
}

/** The routine for the baby's age today, or null while the birth date is missing. */
export function routineFor(
  birthDate: string | null,
  adjustments: readonly RoutineAdjustment[],
  now: Date,
): ResolvedRoutine | null {
  const months = ageInMonths(birthDate, now);
  if (months === null) return null;
  return resolveAge(referenceAge(months), adjustments);
}

/**
 * Why a span cannot be kept, or null when it can. Wheels give whole numbers, so only the order
 * and the bounds can be wrong. A longest wake window of zero would predict the next sleep for now.
 */
export function spanProblem(field: RoutineField, span: Span): "order" | "range" | null {
  const top = isCountField(field) ? NAP_COUNT_MAX : SPAN_MAX_MINUTES;
  if (!Number.isInteger(span.min) || !Number.isInteger(span.max)) return "range";
  if (span.min < 0 || span.max < 1 || span.max > top) return "range";
  if (span.min > span.max) return "order";
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSpan(field: RoutineField, value: unknown): Span | null {
  if (!isRecord(value) || typeof value.min !== "number" || typeof value.max !== "number") {
    return null;
  }
  const span = { min: value.min, max: value.max };
  return spanProblem(field, span) === null ? span : null;
}

/**
 * The saved changes, keeping what still fits the reference: a known age, once, and fields the
 * reference has a figure for that differ from it. Ages come back in reference order. A figure equal
 * to the reference is not a change (a hand-edited save, or a reference corrected since), so it is
 * dropped here too: the hash, `phoneHasLog` and the Ajustado badge then agree with `saveRoutineAge`.
 */
export function parseRoutine(value: unknown): RoutineAdjustment[] {
  if (!Array.isArray(value)) return [];
  const byAge = new Map<number, RoutineAdjustment>();
  for (const item of value) {
    if (!isRecord(item) || typeof item.fromMonth !== "number") continue;
    const row = referenceAgeFrom(item.fromMonth);
    if (!row || byAge.has(row.fromMonth)) continue;
    const adjustment: RoutineAdjustment = { fromMonth: row.fromMonth };
    let any = false;
    for (const field of ROUTINE_FIELDS) {
      const reference = row.values[field];
      if (reference === null) continue;
      const span = parseSpan(field, item[field]);
      if (span && !sameSpan(span, reference)) {
        adjustment[field] = span;
        any = true;
      }
    }
    if (any) byAge.set(row.fromMonth, adjustment);
  }
  return ROUTINE_REFERENCE.flatMap((row) => {
    const found = byAge.get(row.fromMonth);
    return found ? [found] : [];
  });
}

// "45min", "1h", "1h15": the sheet's own way of writing a length.
export function formatRoutineMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours}h${String(rest).padStart(2, "0")}` : `${hours}h`;
}

export function formatSpan(field: RoutineField, span: Span | null): string {
  if (span === null) return "—";
  const one = (value: number) => (isCountField(field) ? String(value) : formatRoutineMinutes(value));
  return span.min === span.max ? one(span.min) : `${one(span.min)} – ${one(span.max)}`;
}

export function ageLabel(row: RoutineAge, locale: Locale): string {
  if (row.toMonth === null) {
    const years = row.fromMonth / 12;
    return locale === "pt" ? `${years} anos ou mais` : `${years} years and up`;
  }
  const unit =
    locale === "pt" ? (row.toMonth === 1 ? "mês" : "meses") : row.toMonth === 1 ? "month" : "months";
  return `${row.fromMonth}–${row.toMonth} ${unit}`;
}

/**
 * The first of the parent's edits that cannot be kept, in screen order, or null. The fields are the
 * ones the reference has a figure for at this age. A first window of zero is refused here and not in
 * `spanProblem`: a log from when it was the low end of a range may hold one, and reads as it is.
 */
export function routineEditProblem(
  row: RoutineAge,
  edits: Partial<Record<RoutineField, Span>>,
): { field: RoutineField; kind: "order" | "range" } | null {
  for (const field of ROUTINE_FIELDS) {
    const span = edits[field];
    if (row.values[field] === null || !span) continue;
    const kind = field === "wakeWindow" && span.min < 1 ? "range" : spanProblem(field, span);
    if (kind) return { field, kind };
  }
  return null;
}

/** The fields an age can be adjusted on, with their current figures, as a draft. */
export function routineDraft(resolved: ResolvedRoutine): Partial<Record<RoutineField, Span>> {
  const draft: Partial<Record<RoutineField, Span>> = {};
  for (const field of ROUTINE_FIELDS) {
    const span = resolved.values[field];
    if (span) draft[field] = span;
  }
  return draft;
}
