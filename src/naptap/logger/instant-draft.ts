import { parseAmount } from "@/naptap/domain/amount.ts";
import type { InstantDraft } from "@/naptap/domain/log/instant.ts";
import type { MessageKey } from "@/naptap/i18n.ts";
import type { DiaperCondition, DoseUnit } from "@/naptap/domain/types.ts";
import { instantTime } from "./time-rules.ts";

export type InstantKind = InstantDraft["kind"];

/** What the medicine, diaper and health forms hold, as typed: each kind its own fields. */
export type InstantFields =
  | { kind: "medicine"; name: string; amount: string; unit: DoseUnit; note: string }
  | { kind: "diaper"; condition: DiaperCondition | undefined; note: string }
  | { kind: "health"; title: string; note: string };

type Parsed = { draft: InstantDraft } | { problem: MessageKey };

/**
 * The draft these fields save at `at`, or what the form still needs. The one place typed text
 * becomes a draft: a medicine or health entry with no name takes its note as the name.
 */
export function parseInstantFields(fields: InstantFields, at: string): Parsed {
  switch (fields.kind) {
    case "medicine": {
      const name = fields.name.trim();
      const note = fields.note.trim();
      if (!(name || note)) return { problem: "form.medicineName" };
      const amount = parseAmount(fields.amount);
      if (amount === null) return { problem: "form.medicineAmount" };
      return { draft: { kind: "medicine", name: name || note, amount, unit: fields.unit, at, note: name ? fields.note : "" } };
    }
    case "diaper":
      if (!fields.condition) return { problem: "form.diaper" };
      return { draft: { kind: "diaper", condition: fields.condition, at, note: fields.note } };
    case "health": {
      const title = fields.title.trim();
      const note = fields.note.trim();
      if (!(title || note)) return { problem: "form.healthTitle" };
      return { draft: { kind: "health", title: title || note, at, note: title ? fields.note : "" } };
    }
  }
}

/** The draft to save, or the message saying why not. A missing field comes before a future time. */
export function planInstantSave(input: {
  fields: InstantFields;
  atLocal: string;
  storedAt: string | undefined;
  now: number;
}): Parsed {
  const parsed = parseInstantFields(input.fields, "");
  if ("problem" in parsed) return parsed;
  const time = instantTime(input.storedAt, input.atLocal, input.now);
  if ("problem" in time) return time;
  return { draft: { ...parsed.draft, at: time.at } };
}
