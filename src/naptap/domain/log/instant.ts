import { isStorableAmount } from "../amount.ts";
import { changed, refused, unchanged, type Change } from "../change.ts";
import type { DiaperCondition, DoseUnit, LogEntry, LogState } from "../types.ts";
import { editedInstantProblem, instantProblem, newId, trimName, trimNote } from "./shared.ts";

/** What the medicine, diaper and health forms save: every field present, as the form read it. */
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
      condition: DiaperCondition;
      at: string;
      note: string;
    }
  | {
      kind: "health";
      title: string;
      at: string;
      note: string;
    };

type InstantEntry = Extract<LogEntry, { kind: InstantDraft["kind"] }>;

/** The entry a draft stores, or why it cannot be stored. */
function entryOf(id: string, draft: InstantDraft): InstantEntry | Change {
  const note = trimNote(draft.note);
  switch (draft.kind) {
    case "medicine": {
      const name = trimName(draft.name);
      if (!name) return refused("form.medicineName");
      if (!isStorableAmount(draft.amount)) return refused("form.medicineAmount");
      return { id, kind: "medicine", at: draft.at, name, amount: draft.amount, unit: draft.unit, note };
    }
    case "diaper":
      return { id, kind: "diaper", at: draft.at, condition: draft.condition, note };
    case "health": {
      const title = trimName(draft.title);
      if (!title) return refused("form.healthTitle");
      return { id, kind: "health", at: draft.at, title, note };
    }
  }
}

const isChange = (value: InstantEntry | Change): value is Change => !("id" in value);

export function createInstant(
  state: LogState,
  draft: InstantDraft,
  now: Date,
): Change {
  const problem = instantProblem(draft.at, now);
  if (problem) return refused(problem);
  const entry = entryOf(newId(), draft);
  if (isChange(entry)) return entry;
  return changed({ ...state, entries: [...state.entries, entry] });
}

export function updateInstant(
  state: LogState,
  id: string,
  draft: InstantDraft,
  now: Date,
): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== draft.kind) return refused("log.entryGone");
  const problem = editedInstantProblem(current.at, draft.at, now);
  if (problem) return refused(problem);
  const entry = entryOf(id, draft);
  if (isChange(entry)) return entry;
  if (sameFields(entry, current)) return unchanged;
  return changed({ ...state, entries: state.entries.map((item) => (item.id === id ? entry : item)) });
}

// Every field holds a string or a number, so one comparison per field says it.
function sameFields(a: InstantEntry, b: InstantEntry): boolean {
  const left: Record<string, unknown> = a;
  const right: Record<string, unknown> = b;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => left[key] === right[key]);
}
