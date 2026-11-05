import { isStorableAmount } from "../amount.ts";
import type { DiaperCondition, DoseUnit, LogState } from "../types.ts";
import { editedInstantAt, instantAt, newId, trimName, trimNote } from "./shared.ts";

export type InstantDraft =
  | {
      kind: "medicine";
      name: string;
      amount: number;
      unit: DoseUnit;
      at: string;
      note: string;
    }
  | {
      kind: "diaper";
      condition?: DiaperCondition;
      at: string;
      note: string;
    }
  | {
      kind: "health";
      title: string;
      at: string;
      note: string;
    };

export function createInstant(
  state: LogState,
  draft: InstantDraft,
  now: Date,
): LogState {
  if (draft.kind === "medicine") {
    if (!trimName(draft.name)) return state;
    if (!isStorableAmount(draft.amount)) return state;
    return {
      ...state,
      entries: [
        ...state.entries,
        {
          id: newId(),
          kind: "medicine",
          at: instantAt(draft.at, now),
          name: trimName(draft.name),
          amount: draft.amount,
          unit: draft.unit,
          note: trimNote(draft.note),
        },
      ],
    };
  }
  if (draft.kind === "diaper") {
    if (!draft.condition) return state;
    return {
      ...state,
      entries: [
        ...state.entries,
        {
          id: newId(),
          kind: "diaper",
          at: instantAt(draft.at, now),
          condition: draft.condition,
          note: trimNote(draft.note),
        },
      ],
    };
  }
  if (!trimName(draft.title)) return state;
  return {
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "health",
        at: instantAt(draft.at, now),
        title: trimName(draft.title),
        note: trimNote(draft.note),
      },
    ],
  };
}

export function updateInstant(
  state: LogState,
  id: string,
  draft: InstantDraft,
  now: Date,
): LogState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== draft.kind) return state;
  if (draft.kind === "medicine") {
    if (!trimName(draft.name) || !isStorableAmount(draft.amount)) return state;
    return {
      ...state,
      entries: state.entries.map((entry) =>
        entry.id === id && entry.kind === "medicine"
          ? {
              ...entry,
              at: editedInstantAt(entry.at, draft.at, now),
              name: trimName(draft.name),
              amount: draft.amount,
              unit: draft.unit,
              note: trimNote(draft.note),
            }
          : entry,
      ),
    };
  }
  if (draft.kind === "diaper") {
    if (!draft.condition) return state;
    const condition = draft.condition;
    return {
      ...state,
      entries: state.entries.map((entry) =>
        entry.id === id && entry.kind === "diaper"
          ? {
              ...entry,
              at: editedInstantAt(entry.at, draft.at, now),
              condition,
              note: trimNote(draft.note),
            }
          : entry,
      ),
    };
  }
  if (!trimName(draft.title)) return state;
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "health"
        ? {
            ...entry,
            at: editedInstantAt(entry.at, draft.at, now),
            title: trimName(draft.title),
            note: trimNote(draft.note),
          }
        : entry,
    ),
  };
}
