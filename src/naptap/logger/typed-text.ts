import { isStorableAmount } from "@/naptap/domain/amount.ts";

// What a form's draft parser makes of typed text. The forms trim and read here; the log refuses
// what it would have to trim, cut or round (domain/log/shared.ts, domain/amount.ts), and never
// repairs it.

/**
 * The note a form saves: what the parent typed, without the spaces around it. The note row
 * (rows.tsx) caps its length, so every form's save passes its note through here.
 */
export function parseNote(typed: string): string {
  return typed.trim();
}

/** An amount as typed ("0,5" or "0.5"), or null if it is not one the store can hold. */
export function parseAmount(typed: string): number | null {
  const trimmed = typed.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return isStorableAmount(value) ? value : null;
}
