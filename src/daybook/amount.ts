/**
 * A dose the store can hold: above 0, up to 10 000, at most two decimals. One that has more is
 * refused, never rounded. The tolerance absorbs float error (0.29 * 100 is 28.999999999999996).
 */
export function isStorableAmount(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (value <= 0 || value > 10_000) return false;
  const cents = value * 100;
  return Math.abs(cents - Math.round(cents)) < 1e-6;
}
