// A wheel that wraps (59 → 00) is the same numbers drawn many times over. The wheel starts in
// the middle copy and is put back there, invisibly, once it stops, so a thumb never reaches
// either end. These are the positions; the scrolling is in drum.tsx.

/** Fewer numbers than this have nothing to wrap round: the wheel stops at both ends instead. */
const LOOP_MIN = 3;
/** Numbers above and below the middle copy, at least: a long flick on a phone stays inside. */
const RUNWAY = 120;

export function loops(count: number): boolean {
  return count >= LOOP_MIN;
}

/** Copies on each side of the middle one. */
function sideCopies(count: number): number {
  return loops(count) ? Math.max(2, Math.ceil(RUNWAY / count)) : 0;
}

/** How many times the numbers are drawn: the middle copy and its runway on both sides. */
export function copiesFor(count: number): number {
  return sideCopies(count) * 2 + 1;
}

export function wrap(index: number, count: number): number {
  return ((index % count) + count) % count;
}

/** The position of `value` in the middle copy. */
export function homeIndex(value: number, count: number): number {
  return sideCopies(count) * count + value;
}

/**
 * The position of `value` closest to where the wheel is, so a tap or a key turns it the short
 * way: from 58, 01 is three steps down, not fifty-seven up.
 */
export function nearestIndex(current: number, value: number, count: number): number {
  let delta = wrap(value - wrap(current, count), count);
  if (delta > count / 2) delta -= count;
  return current + delta;
}

/** The same number's position in the middle copy, where the wheel goes back to once it stops. */
export function recentredIndex(index: number, count: number): number {
  return homeIndex(wrap(index, count), count);
}
