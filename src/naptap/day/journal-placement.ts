import type { JournalEventRow } from "@/naptap/domain/journal-layout.ts";

export const HOUR_PX = 44;
// Below this a gap block cannot hold the label above the duration on two lines.
const AWAKE_TWO_LINES_PX = 38;
// A sleep block this tall holds its name, its duration and its times on three lines.
export const SLEEP_THREE_LINES_PX = 66;
// .naptap-canvas margin-top. The scroller already ends above the tab bar, so the
// scroll inset is 0; this margin is part of the now line's offset.
export const CANVAS_TOP = 14;

export function awakeGapIsShort(height: number, gapMs: number): boolean {
  if (height >= AWAKE_TWO_LINES_PX) return false;
  const totalMinutes = Math.floor(gapMs / 60_000);
  // One-line nowrap fits "47min" but not "acordado há" + "1h 1min" in 112px.
  return totalMinutes < 60;
}

export function nowScrollTop(
  nowY: number,
  clientHeight: number,
  scrollHeight: number,
  insetBottom: number,
): number {
  const visibleHeight = Math.max(0, clientHeight - insetBottom);
  const target = nowY - (2 / 3) * visibleHeight;
  const maxScroll = Math.max(0, scrollHeight - clientHeight);
  return Math.min(maxScroll, Math.max(0, target));
}

/** Where a minute of the day sits on the track, in px from its top. */
export function y(minute: number): number {
  return (minute / 60) * HOUR_PX;
}

// Each block is 28px tall and its tap area reaches `EVENT_REACH` past it on both sides (44px in
// all). Blocks sit at least `EVENT_GAP` apart, so close events split the space between them:
// the reaches never overlap, and a tap lands on the nearest block.
const EVENT_H = 28;
const EVENT_GAP = 4;
const EVENT_REACH = 8;

export function placeEvents(rows: readonly JournalEventRow[]) {
  const placed: { row: JournalEventRow; pin: number; top: number; up: number; down: number }[] =
    [];
  let lastBottom = -Infinity;
  for (const row of [...rows].sort((a, b) => a.minute - b.minute)) {
    const pin = y(row.minute);
    const top = Math.max(pin - 14, lastBottom + EVENT_GAP);
    const up = Math.min(EVENT_REACH, (top - lastBottom) / 2);
    const before = placed[placed.length - 1];
    if (before) before.down = up;
    placed.push({ row, pin, top, up, down: EVENT_REACH });
    lastBottom = top + EVENT_H;
  }
  return placed;
}

// A timed event (a feed, a timer) is drawn in the sleep column as a block as long as it lasted,
// at least this tall to read and tap. Blocks that would touch are pushed down, never shortened.
const SPAN_MIN_H = 18;
const SPAN_GAP = 2;

// Each span's tap area reaches past it up to 44px in all, but never over a neighbour: close spans
// split the space between them, as event pins do, and a reach stops at a sleep block's edge (and
// is none inside one), so the sleep stays tappable around a feed drawn over it.
const SPAN_TAP = 44;

export function placeSpans(
  rows: readonly JournalEventRow[],
  sleeps: readonly { top: number; bottom: number }[] = [],
) {
  const placed: { row: JournalEventRow; top: number; height: number; up: number; down: number }[] =
    [];
  let lastBottom = -Infinity;
  for (const row of [...rows].sort((a, b) => a.minute - b.minute)) {
    const top = Math.max(y(row.minute), lastBottom + SPAN_GAP);
    const height = Math.max(SPAN_MIN_H, y(row.endMinute ?? row.minute) - y(row.minute));
    const reach = Math.max(0, (SPAN_TAP - height) / 2);
    const up = Math.min(reach, (top - lastBottom) / 2);
    const before = placed[placed.length - 1];
    if (before) before.down = Math.min(before.down, up);
    placed.push({ row, top, height, up, down: reach });
    lastBottom = top + height;
  }
  for (const span of placed) {
    const bottom = span.top + span.height;
    for (const sleep of sleeps) {
      if (sleep.bottom <= span.top) span.up = Math.min(span.up, span.top - sleep.bottom);
      else if (sleep.top >= bottom) span.down = Math.min(span.down, sleep.top - bottom);
      else {
        if (sleep.top < span.top) span.up = 0;
        if (sleep.bottom > bottom) span.down = 0;
      }
    }
  }
  return placed;
}
