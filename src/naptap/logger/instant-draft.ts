import { parseAmount } from "@/naptap/domain/amount.ts";
import type { InstantDraft } from "@/naptap/domain/log/instant.ts";
import type { MessageKey } from "@/naptap/i18n.ts";
import type { DiaperCondition, DoseUnit } from "@/naptap/domain/types.ts";
import { instantTime } from "./time-rules.ts";

export type InstantKind = "medicine" | "diaper" | "health";

/** What the medicine, diaper and health forms hold, as typed. */
export type InstantFields = {
  name: string;
  amount: string;
  unit: DoseUnit;
  title: string;
  condition: DiaperCondition | undefined;
  note: string;
};

/** What the form still needs before it can save, or null. */
export function instantFieldsProblem(kind: InstantKind, fields: InstantFields): MessageKey | null {
  if (kind === "medicine") {
    if (!(fields.name.trim() || fields.note.trim())) return "form.medicineName";
    if (parseAmount(fields.amount) === null) return "form.medicineAmount";
    return null;
  }
  if (kind === "diaper") return fields.condition ? null : "form.diaper";
  return fields.title.trim() || fields.note.trim() ? null : "form.healthTitle";
}

/** What the log is asked to store for fields that passed `instantFieldsProblem`. */
export function instantDraft(kind: InstantKind, fields: InstantFields, at: string): InstantDraft | null {
  const nameTrim = fields.name.trim();
  const titleTrim = fields.title.trim();
  const noteTrim = fields.note.trim();
  if (kind === "medicine") {
    const dose = parseAmount(fields.amount);
    if (dose === null) return null;
    return {
      kind: "medicine",
      name: nameTrim || noteTrim,
      amount: dose,
      unit: fields.unit,
      at,
      note: nameTrim ? fields.note : "",
    };
  }
  if (kind === "diaper") {
    return fields.condition ? { kind: "diaper", condition: fields.condition, at, note: fields.note } : null;
  }
  return {
    kind: "health",
    title: titleTrim || noteTrim,
    at,
    note: titleTrim ? fields.note : "",
  };
}

/** The draft to save, or the message saying why not. A missing field comes before a future time. */
export function planInstantSave(input: {
  kind: InstantKind;
  fields: InstantFields;
  atLocal: string;
  storedAt: string | undefined;
  now: number;
}): { draft: InstantDraft } | { problem: MessageKey } {
  const missing = instantFieldsProblem(input.kind, input.fields);
  if (missing) return { problem: missing };
  const time = instantTime(input.storedAt, input.atLocal, input.now);
  if ("problem" in time) return time;
  const draft = instantDraft(input.kind, input.fields, time.at);
  return draft ? { draft } : { problem: "form.medicineAmount" };
}
