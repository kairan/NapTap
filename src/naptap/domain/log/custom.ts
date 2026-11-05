import { isStorableAmount } from "../amount.ts";
import type { CustomEntry, LogState, Measure, EventType } from "../types.ts";
import { isAmountUnit } from "../types.ts";
import {
  editedInstantAt,
  instantAt,
  isValidEnd,
  isValidStart,
  nextIntervalTimes,
  newId,
  trimNote,
} from "./shared.ts";

/** An amount this type can hold, as given: absent, or a storable value in a known unit. */
function measureFits(type: EventType, amount: Measure | null | undefined): boolean {
  if (amount === undefined || amount === null) return true;
  return type.amount === true && isStorableAmount(amount.value) && isAmountUnit(amount.unit);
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
export function runningTimer(state: LogState, typeId: string): CustomEntry | null {
  return (
    state.entries.find(
      (entry): entry is CustomEntry =>
        entry.kind === "custom" && entry.typeId === typeId && entry.mode === "timer" && entry.endedAt === null,
    ) ?? null
  );
}

/** A timer of this type that has not been stopped. */
export function hasRunningTimer(state: LogState, typeId: string): boolean {
  return runningTimer(state, typeId) !== null;
}

export function createCustomEntry(
  state: LogState,
  draft: { typeId: string; at: string; amount?: Measure | null; note: string },
  now: Date,
): LogState {
  const type = state.eventTypes.find((item) => item.id === draft.typeId);
  if (!type || type.timed) return state;
  if (!measureFits(type, draft.amount)) return state;
  return {
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "custom",
        mode: "instant",
        typeId: draft.typeId,
        at: instantAt(draft.at, now),
        ...(draft.amount ? { amount: { value: draft.amount.value, unit: draft.amount.unit } } : {}),
        note: trimNote(draft.note),
      },
    ],
  };
}

/** A timed custom entry that already happened, typed in with its start and end. */
export function createCompletedCustomTimer(
  state: LogState,
  draft: { typeId: string; startedAt: string; endedAt: string; amount?: Measure | null; note: string },
  now: Date,
): LogState {
  const type = state.eventTypes.find((item) => item.id === draft.typeId);
  if (!type?.timed || !measureFits(type, draft.amount)) return state;
  if (!isValidStart(draft.startedAt, now, draft.endedAt)) return state;
  if (!isValidEnd(draft.endedAt, draft.startedAt, now)) return state;
  // A span of no length would be stored but drawn nowhere: Dia and Semana skip it.
  if (Date.parse(draft.endedAt) === Date.parse(draft.startedAt)) return state;
  return {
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
        note: trimNote(draft.note),
      },
    ],
  };
}

export function startCustomTimer(
  state: LogState,
  typeId: string,
  now: Date,
): LogState {
  const type = state.eventTypes.find((item) => item.id === typeId);
  if (!type?.timed) return state;
  const alreadyOpen = state.entries.some(
    (entry) =>
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.typeId === typeId &&
      entry.endedAt === null,
  );
  if (alreadyOpen) return state;
  return {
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
  };
}

export function stopCustomTimer(
  state: LogState,
  id: string,
  now: Date,
): LogState {
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id &&
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.endedAt === null
        ? { ...entry, endedAt: now.toISOString() }
        : entry,
    ),
  };
}

export function resumeCustomTimer(state: LogState, id: string): LogState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "custom" || current.mode !== "timer") return state;
  if (current.endedAt === null) return state;
  // A type whose timer was turned off keeps its old timers as they were, but runs no new one.
  if (!state.eventTypes.find((type) => type.id === current.typeId)?.timed) return state;
  const alreadyOpen = state.entries.some(
    (entry) =>
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.typeId === current.typeId &&
      entry.endedAt === null,
  );
  if (alreadyOpen) return state;
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "custom" && entry.mode === "timer"
        ? { ...entry, endedAt: null }
        : entry,
    ),
  };
}

export function saveCustomTimer(
  state: LogState,
  id: string,
  input: { note: string; startedAt: string; endedAt?: string; amount?: Measure | null },
  now: Date,
): LogState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "custom" || current.mode !== "timer") return state;
  const type = state.eventTypes.find((item) => item.id === current.typeId);
  if (!type || !measureFits(type, input.amount)) return state;
  const times = nextIntervalTimes(current, input, now);
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "custom" && entry.mode === "timer"
        ? withMeasure({ ...entry, note: trimNote(input.note), ...times }, input.amount)
        : entry,
    ),
  };
}

export function updateCustomEntry(
  state: LogState,
  id: string,
  draft: { at: string; amount?: Measure | null; note: string },
  now: Date,
): LogState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "custom" || current.mode !== "instant") return state;
  const type = state.eventTypes.find((item) => item.id === current.typeId);
  if (!type || !measureFits(type, draft.amount)) return state;
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "custom" && entry.mode === "instant"
        ? withMeasure(
            { ...entry, at: editedInstantAt(entry.at, draft.at, now), note: trimNote(draft.note) },
            draft.amount,
          )
        : entry,
    ),
  };
}
