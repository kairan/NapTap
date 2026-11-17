import { isStorableAmount } from "../amount.ts";
import { changed, refused, unchanged, type Change } from "../change.ts";
import type { CustomEntry, LogState, Measure, EventType } from "../types.ts";
import { isAmountUnit } from "../types.ts";
import type { TimerCustomEntry } from "../entry-span.ts";
import { openEntry } from "./open-entry.ts";
import {
  editedInstantProblem,
  instantProblem,
  intervalProblem,
  isStoredNote,
  newId,
  typedSpanProblem,
} from "./shared.ts";

/** An amount this type can hold, as given: absent, or a storable value in a known unit. */
function measureFits(type: EventType, amount: Measure | null | undefined): boolean {
  if (amount === undefined || amount === null) return true;
  return type.amount === true && isStorableAmount(amount.value) && isAmountUnit(amount.unit);
}

/** Why an amount and a note cannot be stored on an entry of this type as given, or null. */
function fieldsProblem(type: EventType, draft: { amount?: Measure | null; note: string }): Change | null {
  if (!measureFits(type, draft.amount)) return refused("form.amount");
  return isStoredNote(draft.note) ? null : refused("log.invalid");
}

/** The entry with its amount after an edit: undefined keeps it, null clears it. */
function withMeasure<T extends { amount?: Measure }>(entry: T, amount: Measure | null | undefined): T {
  const next = { ...entry };
  const measure = amount === undefined ? entry.amount : amount;
  if (measure) next.amount = { value: measure.value, unit: measure.unit };
  else delete next.amount;
  return next;
}

/** The timer of this type that has not been stopped. */
export function runningTimer(state: LogState, typeId: string): TimerCustomEntry | null {
  return openEntry(state.entries, { typeId });
}

export function createCustomEntry(
  state: LogState,
  draft: { typeId: string; at: string; amount?: Measure | null; note: string },
  now: Date,
): Change {
  const type = state.eventTypes.find((item) => item.id === draft.typeId);
  if (!type || type.timed) return refused("log.typeGone");
  const fields = fieldsProblem(type, draft);
  if (fields) return fields;
  const problem = instantProblem(draft.at, now);
  if (problem) return refused(problem);
  return changed({
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "custom",
        mode: "instant",
        typeId: draft.typeId,
        at: draft.at,
        ...(draft.amount ? { amount: { value: draft.amount.value, unit: draft.amount.unit } } : {}),
        note: draft.note,
      },
    ],
  });
}

/** A timed custom entry that already happened, typed in with its start and end. */
export function createCompletedCustomTimer(
  state: LogState,
  draft: { typeId: string; startedAt: string; endedAt: string; amount?: Measure | null; note: string },
  now: Date,
): Change {
  const type = state.eventTypes.find((item) => item.id === draft.typeId);
  if (!type?.timed) return refused("log.typeGone");
  const fields = fieldsProblem(type, draft);
  if (fields) return fields;
  const problem = typedSpanProblem(draft.startedAt, draft.endedAt, now);
  if (problem) return refused(problem);
  // A span of no length would be stored but drawn nowhere: Dia and Semana skip it.
  if (Date.parse(draft.endedAt) === Date.parse(draft.startedAt)) return refused("form.endBeforeStart");
  return changed({
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "custom",
        mode: "timer",
        typeId: draft.typeId,
        startedAt: draft.startedAt,
        endedAt: draft.endedAt,
        ...(draft.amount ? { amount: { value: draft.amount.value, unit: draft.amount.unit } } : {}),
        note: draft.note,
      },
    ],
  });
}

/** Starting a timer of a type that already runs one is nothing to do: the same tap twice. */
export function startCustomTimer(
  state: LogState,
  typeId: string,
  now: Date,
): Change {
  const type = state.eventTypes.find((item) => item.id === typeId);
  if (!type?.timed) return refused("log.typeGone");
  if (runningTimer(state, typeId)) return unchanged;
  return changed({
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "custom",
        mode: "timer",
        typeId,
        startedAt: now.toISOString(),
        endedAt: null,
        note: "",
      },
    ],
  });
}

function timerOf(state: LogState, id: string): TimerCustomEntry | null {
  const entry = state.entries.find((item) => item.id === id);
  return entry?.kind === "custom" && entry.mode === "timer" ? entry : null;
}

function withTimer(state: LogState, entry: TimerCustomEntry): Change {
  return changed({ ...state, entries: state.entries.map((item) => (item.id === entry.id ? entry : item)) });
}

export function stopCustomTimer(
  state: LogState,
  id: string,
  now: Date,
): Change {
  const current = timerOf(state, id);
  if (!current) return refused("log.entryGone");
  if (current.endedAt !== null) return unchanged;
  return withTimer(state, { ...current, endedAt: now.toISOString() });
}

export function resumeCustomTimer(state: LogState, id: string): Change {
  const current = timerOf(state, id);
  if (!current) return refused("log.entryGone");
  if (current.endedAt === null) return unchanged;
  // A type whose timer was turned off keeps its old timers as they were, but runs no new one.
  if (!state.eventTypes.find((type) => type.id === current.typeId)?.timed) return refused("log.typeGone");
  if (runningTimer(state, current.typeId)) return refused("log.otherRunning");
  return withTimer(state, { ...current, endedAt: null });
}

/** Stores the edit page's times, amount and note on a timer, as given, or refuses them. */
export function saveCustomTimer(
  state: LogState,
  id: string,
  input: { note: string; startedAt: string; endedAt?: string; amount?: Measure | null },
  now: Date,
): Change {
  const current = timerOf(state, id);
  if (!current) return refused("log.entryGone");
  const type = state.eventTypes.find((item) => item.id === current.typeId);
  if (!type) return refused("log.typeGone");
  const fields = fieldsProblem(type, input);
  if (fields) return fields;
  const endedAt = current.endedAt === null ? undefined : (input.endedAt ?? current.endedAt);
  const problem = intervalProblem(current, input.startedAt, endedAt, now.getTime());
  if (problem) return refused(problem);
  const saved = withMeasure(
    { ...current, note: input.note, startedAt: input.startedAt, endedAt: endedAt ?? null },
    input.amount,
  );
  return sameCustom(saved, current) ? unchanged : withTimer(state, saved);
}

export function updateCustomEntry(
  state: LogState,
  id: string,
  draft: { at: string; amount?: Measure | null; note: string },
  now: Date,
): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "custom" || current.mode !== "instant") return refused("log.entryGone");
  const type = state.eventTypes.find((item) => item.id === current.typeId);
  if (!type) return refused("log.typeGone");
  const fields = fieldsProblem(type, draft);
  if (fields) return fields;
  const problem = editedInstantProblem(current.at, draft.at, now);
  if (problem) return refused(problem);
  const saved = withMeasure({ ...current, at: draft.at, note: draft.note }, draft.amount);
  if (sameCustom(saved, current)) return unchanged;
  return changed({ ...state, entries: state.entries.map((entry) => (entry.id === id ? saved : entry)) });
}

function sameCustom(a: CustomEntry, b: CustomEntry): boolean {
  const sameAmount =
    a.amount === undefined || b.amount === undefined
      ? a.amount === b.amount
      : a.amount.value === b.amount.value && a.amount.unit === b.amount.unit;
  const sameTime =
    a.mode === "instant" && b.mode === "instant"
      ? a.at === b.at
      : a.mode === "timer" && b.mode === "timer" && a.startedAt === b.startedAt && a.endedAt === b.endedAt;
  return sameTime && sameAmount && a.note === b.note;
}
