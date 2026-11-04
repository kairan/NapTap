import { useState } from "react";
import { parseAmount } from "@/daybook/domain/amount.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import type { AmountUnit, CustomEntry, DaybookEntry, Measure } from "@/daybook/domain/types.ts";

/** The unit this type was last logged in, or ml. */
export function lastMeasureUnit(entries: readonly DaybookEntry[], typeId: string): AmountUnit {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const other = entries[i];
    if (other?.kind === "custom" && other.typeId === typeId && other.amount) return other.amount.unit;
  }
  return "ml";
}

/** What to save: undefined keeps the stored amount, null clears it, "refused" says no. */
export function measureToSave(
  field: { takesAmount: boolean; dirty: boolean; text: string; unit: AmountUnit },
): Measure | null | undefined | "refused" {
  if (!field.takesAmount || !field.dirty) return undefined;
  if (!field.text.trim()) return null;
  const value = parseAmount(field.text);
  return value === null ? "refused" : { value, unit: field.unit };
}

/**
 * The amount (Montante) on a custom entry of a type that takes one. Empty means none. A value
 * left as it was is kept exactly as stored; a changed one must be one the store can hold.
 */
export function useMeasureField(entry: CustomEntry | null, typeId: string, takesAmount: boolean) {
  const { store } = useDaybook();
  const [initialText] = useState(() => (entry?.amount ? String(entry.amount.value) : ""));
  // A new entry starts in the unit this type was last logged in.
  const [initialUnit] = useState<AmountUnit>(() =>
    entry?.amount ? entry.amount.unit : lastMeasureUnit(store.entries, typeId),
  );
  const [text, setText] = useState(initialText);
  const [unit, setUnit] = useState<AmountUnit>(initialUnit);
  const dirty = takesAmount && (text !== initialText || unit !== initialUnit);
  return {
    takesAmount,
    text,
    setText,
    unit,
    setUnit,
    dirty,
    read: () => measureToSave({ takesAmount, dirty, text, unit }),
  };
}

export type MeasureField = ReturnType<typeof useMeasureField>;
