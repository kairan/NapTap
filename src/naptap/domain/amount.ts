/**
 * At most two decimals, exactly: the number is the one its two-decimal text reads back as.
 * 0.29 and 1.1 pass (their nearest doubles are what "0.29" and "1.10" parse to); 1.005,
 * 1.000000005 and 1e-9 do not. No tolerance, so nothing passes that would show more decimals
 * than the edit form accepts, and nothing positive passes whose cents are 0.
 */
export function hasAtMostTwoDecimals(value: number): boolean {
  return Number.isFinite(value) && Number(value.toFixed(2)) === value;
}

/** A dose the store can hold: above 0, up to 10 000, at most two decimals. Refused, never rounded. */
export function isStorableAmount(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (value <= 0 || value > 10_000) return false;
  return hasAtMostTwoDecimals(value);
}

/** An amount as typed ("0,5" or "0.5"), or null if it is not one the store can hold. */
export function parseAmount(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return isStorableAmount(value) ? value : null;
}
