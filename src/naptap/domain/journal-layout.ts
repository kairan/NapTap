import { sideTotals } from "./log/breast.ts";
import { dayKey, isSameDay, startOfDay } from "./time.ts";
import type { BreastEntry, LogEntry, SleepEntry } from "./types.ts";
import { sleepActiveMs, sleepKindOf } from "./log/sleep.ts";

export type JournalSleepLabel = "soneca" | "noite";

export type JournalSleepBlock = {
  id: string;
  label: JournalSleepLabel;
  startMinute: number;
  endMinute: number;
  /** The real instants the block spans, for labels and lengths; the minutes only place it. */
  startMs: number;
  endMs: number;
  open: boolean;
};

export type JournalAwakeGap = {
  startMinute: number;
  endMinute: number;
  startMs: number;
  endMs: number;
  toNow: boolean;
};

export type JournalEventKind = "breast" | "diaper" | "medicine" | "health" | "custom";

export type JournalEventRow = {
  id: string;
  kind: JournalEventKind;
  typeId?: string;
  minute: number;
  /** The instant the row starts at, for its label. */
  atMs: number;
  endMinute: number | null;
  /** The instant a timed row ends at (now while it runs), clipped to the day; null for an instant. */
  endMs: number | null;
  open?: boolean;
};

export type JournalTotals = {
  /** All sleep inside the calendar day, naps and night alike, a running one counted up to now. */
  sleepMs: number;
  /** The journal's sleep blocks of the day that are naps (Sesta); a night sleep is not counted. */
  napCount: number;
  /** The time those naps hold inside the day, less their pauses. */
  napMs: number;
  /** The sleeps marked Sono noturno in the night before the day (see `nightBounds`). */
  nightSleepCount: number;
  /** Their length, each whole, less its pause. */
  nightSleepMs: number;
  feedMs: number;
  feedCount: number;
  diaperCount: number;
};

export type JournalWeekDay = {
  key: string;
  sleepMs: number;
};

export type DayJournal = {
  sleepBlocks: JournalSleepBlock[];
  awakeGaps: JournalAwakeGap[];
  eventRows: JournalEventRow[];
  totals: JournalTotals;
  week: JournalWeekDay[];
  now: { minute: number } | null;
};

const MIN_AWAKE_GAP_MINUTES = 40;

/** The end of the local day: the next local midnight, which is 23 or 25 hours on a DST day. */
export function dayEndMs(day: Date): number {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
}

/**
 * Where an instant sits on the day's 0..1440 track, read off the wall clock (fractional minutes),
 * never as the ms since midnight: on a DST day those differ by an hour after the change. An
 * instant before the day is 0 and one at or after the next midnight is 1440, so nothing leaves
 * the track.
 *
 * The track is the clock face, so it only ever moves forward: where the clocks go back in October
 * the hour 01:00 to 01:59 is read twice, and the second pass is held at the end of the first
 * (minute 120) instead of reading 60..120 again. Later therefore never maps earlier, and a span
 * that starts in the first pass and ends in the second still ends at or after its start. The
 * price is that the second pass takes no room: a span inside it is a point on the track. So the
 * minutes only place things; every label and length comes from the instants themselves
 * (`startMs`, `endMs`, `atMs` on the journal). A skipped hour in March has no minutes at all.
 */
export function minuteOfDay(ms: number, day: Date): number {
  const dayStartMs = startOfDay(day).getTime();
  if (ms <= dayStartMs) return 0;
  if (ms >= dayEndMs(day)) return 1440;
  const at = new Date(ms);
  const wall = (date: Date) =>
    date.getHours() * 60 +
    date.getMinutes() +
    date.getSeconds() / 60 +
    date.getMilliseconds() / 60_000;
  // The same clock reading on this day, taken as the first time the clocks showed it. It is the
  // instant itself unless this is the second pass of a repeated hour.
  const firstPass = new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    at.getHours(),
    at.getMinutes(),
    at.getSeconds(),
    at.getMilliseconds(),
  ).getTime();
  if (firstPass >= ms) return wall(at);
  // Find the instant the clocks went back (the offset of `firstPass` differs from `ms`'s there);
  // before it the clock ran with the elapsed time, so that is how many minutes the first pass had.
  let before = firstPass;
  let after = ms;
  const offsetAfter = at.getTimezoneOffset();
  while (after - before > 1) {
    const mid = Math.floor((before + after) / 2);
    if (new Date(mid).getTimezoneOffset() === offsetAfter) after = mid;
    else before = mid;
  }
  return (after - dayStartMs) / 60_000;
}

export function sleepLabelOf(entry: Pick<SleepEntry, "startedAt" | "sleepKind">): JournalSleepLabel {
  return sleepKindOf(entry) === "nap" ? "soneca" : "noite";
}

function entryEndMs(entry: LogEntry, now: Date): number {
  if (
    entry.kind === "sleep" ||
    entry.kind === "breast" ||
    (entry.kind === "custom" && entry.mode === "timer")
  ) {
    return entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
  }
  return Date.parse(entry.at);
}

function clipSleepBlock(
  entry: Extract<LogEntry, { kind: "sleep" }>,
  day: Date,
  now: Date,
): { block: JournalSleepBlock; durationMs: number } | null {
  const dayStartMs = startOfDay(day).getTime();
  const dayEnd = dayEndMs(day);
  const rawStart = Date.parse(entry.startedAt);
  const startMs = Math.max(rawStart, dayStartMs);
  const endMs = Math.min(entryEndMs(entry, now), dayEnd);
  // A sleep started this very tick is already running, though it has no length yet.
  if (startMs >= dayEnd) return null;
  if (endMs < startMs || (endMs === startMs && entry.endedAt !== null)) return null;
  const open =
    entry.endedAt === null && now.getTime() >= dayStartMs && now.getTime() < dayEnd;
  const startMinute = minuteOfDay(startMs, day);
  // The pause has no place on the bar, so the day gets its share of it.
  const wholeMs = entryEndMs(entry, now) - rawStart;
  const pausedMs =
    wholeMs > 0 ? Math.min(entry.pausedMs ?? 0, wholeMs) * ((endMs - startMs) / wholeMs) : 0;
  return {
    block: {
      id: entry.id,
      label: sleepLabelOf(entry),
      startMinute,
      endMinute: Math.max(startMinute, minuteOfDay(endMs, day)),
      startMs,
      endMs,
      open,
    },
    durationMs: endMs - startMs - pausedMs,
  };
}

/**
 * The night before a day is told apart by the naps around it, not by the clock: it runs from the
 * end of the last nap that started the day before to the start of the first nap of the day
 * itself. Where one of those days has no nap, its calendar edge stands in (the start of the day
 * before, the end of the day), so on a day without naps the evening's night sleep joins it.
 */
export function nightBounds(
  entries: readonly LogEntry[],
  day: Date,
  now: Date,
): { fromMs: number; toMs: number } {
  const dayStartMs = startOfDay(day).getTime();
  const previous = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1);
  const previousStartMs = previous.getTime();
  let fromMs = previousStartMs;
  let lastNapStartMs = -Infinity;
  let toMs = dayEndMs(day);
  for (const entry of entries) {
    if (entry.kind !== "sleep" || sleepKindOf(entry) !== "nap") continue;
    const startMs = Date.parse(entry.startedAt);
    if (startMs >= previousStartMs && startMs < dayStartMs && startMs > lastNapStartMs) {
      lastNapStartMs = startMs;
      fromMs = entryEndMs(entry, now);
    }
    if (startMs >= dayStartMs && startMs < toMs) toMs = startMs;
  }
  return { fromMs, toMs };
}

/**
 * Night sleep of the night before the day (`nightBounds`): the sleeps the parent marked as night
 * that start inside it, each counted whole, less its pause, a running one up to now. A sleep
 * without a mark is left out; the start hour that titles it on the journal is a clock rule.
 */
export function nightSleepForDay(
  entries: readonly LogEntry[],
  day: Date,
  now: Date,
): { count: number; ms: number } {
  const { fromMs, toMs } = nightBounds(entries, day, now);
  let count = 0;
  let ms = 0;
  for (const entry of entries) {
    if (entry.kind !== "sleep" || entry.sleepKind !== "night") continue;
    const startMs = Date.parse(entry.startedAt);
    if (startMs < fromMs || startMs >= toMs) continue;
    count += 1;
    ms += sleepActiveMs(entry, now);
  }
  return { count, ms };
}

/** How much of a sleep the given day holds, less that day's share of its pause. */
export function sleepShareMs(
  entry: Extract<LogEntry, { kind: "sleep" }>,
  day: Date,
  now: Date,
): number {
  return clipSleepBlock(entry, day, now)?.durationMs ?? 0;
}

function sleepMsForDay(entries: readonly LogEntry[], day: Date, now: Date): number {
  let total = 0;
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    const clipped = clipSleepBlock(entry, day, now);
    if (clipped) total += clipped.durationMs;
  }
  return total;
}

function buildSleepBlocks(
  entries: readonly LogEntry[],
  day: Date,
  now: Date,
): JournalSleepBlock[] {
  const blocks: { block: JournalSleepBlock; order: number }[] = [];
  let order = 0;
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    const clipped = clipSleepBlock(entry, day, now);
    if (clipped) {
      blocks.push({ block: clipped.block, order });
      order += 1;
    }
  }
  blocks.sort((a, b) => {
    if (a.block.startMs !== b.block.startMs) return a.block.startMs - b.block.startMs;
    return a.order - b.order;
  });
  return blocks.map((item) => item.block);
}

function gapsBetween(
  blocks: readonly JournalSleepBlock[],
): JournalAwakeGap[] {
  const gaps: JournalAwakeGap[] = [];
  for (let i = 0; i < blocks.length - 1; i++) {
    const { endMinute, endMs } = blocks[i];
    const { startMinute, startMs } = blocks[i + 1];
    // The length is real time, not the track, which is short across the repeated hour.
    if (startMs - endMs >= MIN_AWAKE_GAP_MINUTES * 60_000) {
      gaps.push({ startMinute: endMinute, endMinute: startMinute, startMs: endMs, endMs: startMs, toNow: false });
    }
  }
  return gaps;
}

function asleepAt(blocks: readonly JournalSleepBlock[], nowMs: number): boolean {
  return blocks.some(
    (block) =>
      (block.open && block.startMs <= nowMs && nowMs <= block.endMs) ||
      (block.startMs <= nowMs && nowMs < block.endMs),
  );
}

function buildAwakeGaps(
  blocks: readonly JournalSleepBlock[],
  day: Date,
  now: Date,
): JournalAwakeGap[] {
  const sorted = [...blocks].sort((a, b) => a.startMs - b.startMs);
  if (!isSameDay(day, now)) return gapsBetween(sorted);

  const nowMs = now.getTime();
  const started = sorted.filter((block) => block.startMs <= nowMs);
  const gaps = gapsBetween(started);

  if (!asleepAt(blocks, nowMs)) {
    let gapStartMs = startOfDay(day).getTime();
    let gapStartMinute = 0;
    for (const block of blocks) {
      if (block.endMs <= nowMs && block.endMs > gapStartMs) {
        gapStartMs = block.endMs;
        gapStartMinute = block.endMinute;
      }
    }
    if (nowMs - gapStartMs >= MIN_AWAKE_GAP_MINUTES * 60_000) {
      gaps.push({
        startMinute: gapStartMinute,
        endMinute: minuteOfDay(nowMs, day),
        startMs: gapStartMs,
        endMs: nowMs,
        toNow: true,
      });
    }
  }

  return gaps;
}

function breastRow(
  entry: BreastEntry,
  day: Date,
  now: Date,
): JournalEventRow | null {
  const start = new Date(entry.startedAt);
  if (!isSameDay(start, day)) return null;
  const minute = minuteOfDay(start.getTime(), day);
  const endMs = Math.max(start.getTime(), Math.min(entryEndMs(entry, now), dayEndMs(day)));
  const endMinute = Math.max(minute, minuteOfDay(endMs, day));
  const open =
    entry.endedAt === null && isSameDay(now, day);
  return {
    id: entry.id,
    kind: "breast",
    minute,
    atMs: start.getTime(),
    endMinute,
    endMs,
    ...(open ? { open: true } : {}),
  };
}

function customTimerRow(
  entry: Extract<LogEntry, { kind: "custom"; mode: "timer" }>,
  day: Date,
  now: Date,
): JournalEventRow | null {
  const dayStartMs = startOfDay(day).getTime();
  const dayEnd = dayEndMs(day);
  const rawStart = Date.parse(entry.startedAt);
  const rawEnd = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
  if (rawEnd <= dayStartMs || rawStart >= dayEnd) return null;
  const startMs = Math.max(rawStart, dayStartMs);
  const endMs = Math.min(rawEnd, dayEnd);
  // A timer started this very second has no length yet but is already a row, as a sleep is.
  if (endMs < startMs || (endMs === startMs && entry.endedAt !== null)) return null;
  const open =
    entry.endedAt === null && now.getTime() >= dayStartMs && now.getTime() < dayEnd;
  const minute = minuteOfDay(startMs, day);
  return {
    id: entry.id,
    kind: "custom",
    typeId: entry.typeId,
    minute,
    atMs: startMs,
    endMinute: Math.max(minute, minuteOfDay(endMs, day)),
    endMs,
    ...(open ? { open: true } : {}),
  };
}

function buildEventRows(
  entries: readonly LogEntry[],
  day: Date,
  now: Date,
): JournalEventRow[] {
  const rows: { row: JournalEventRow; order: number }[] = [];
  let order = 0;

  for (const entry of entries) {
    if (entry.kind === "sleep") continue;

    if (entry.kind === "breast") {
      const row = breastRow(entry, day, now);
      if (row) rows.push({ row, order });
      order += 1;
      continue;
    }

    if (entry.kind === "custom" && entry.mode === "timer") {
      const row = customTimerRow(entry, day, now);
      if (row) rows.push({ row, order });
      order += 1;
      continue;
    }

    const at = new Date(entry.at);
    if (!isSameDay(at, day)) {
      order += 1;
      continue;
    }
    const minute = minuteOfDay(at.getTime(), day);
    if (entry.kind === "custom") {
      rows.push({
        row: {
          id: entry.id,
          kind: "custom",
          typeId: entry.typeId,
          minute,
          atMs: at.getTime(),
          endMinute: null,
          endMs: null,
        },
        order,
      });
    } else {
      rows.push({
        row: {
          id: entry.id,
          kind: entry.kind,
          minute,
          atMs: at.getTime(),
          endMinute: null,
          endMs: null,
        },
        order,
      });
    }
    order += 1;
  }

  rows.sort((a, b) => {
    if (a.row.atMs !== b.row.atMs) return a.row.atMs - b.row.atMs;
    return a.order - b.order;
  });
  return rows.map((item) => item.row);
}

function buildTotals(
  entries: readonly LogEntry[],
  day: Date,
  now: Date,
  sleepBlocks: readonly JournalSleepBlock[],
): JournalTotals {
  let sleepMs = 0;
  let napMs = 0;
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    const clipped = clipSleepBlock(entry, day, now);
    if (!clipped) continue;
    sleepMs += clipped.durationMs;
    if (clipped.block.label === "soneca") napMs += clipped.durationMs;
  }

  let feedCount = 0;
  let feedMs = 0;
  for (const entry of entries) {
    if (entry.kind !== "breast") continue;
    if (!isSameDay(new Date(entry.startedAt), day)) continue;
    feedCount += 1;
    const totals = sideTotals(entry, now);
    feedMs += totals.left + totals.right;
  }

  let diaperCount = 0;
  for (const entry of entries) {
    if (entry.kind !== "diaper") continue;
    if (isSameDay(new Date(entry.at), day)) diaperCount += 1;
  }

  const night = nightSleepForDay(entries, day, now);

  return {
    sleepMs,
    napCount: sleepBlocks.filter((block) => block.label === "soneca").length,
    napMs,
    nightSleepCount: night.count,
    nightSleepMs: night.ms,
    feedMs,
    feedCount,
    diaperCount,
  };
}

// The strip scrolls, so it runs from the first logged day (or the selected one, if older) up to
// today, at least a week, and no further back than this.
const MAX_STRIP_DAYS = 120;

function entryStartMs(entry: LogEntry): number {
  if (entry.kind === "custom" && entry.mode === "instant") return Date.parse(entry.at);
  if ("startedAt" in entry) return Date.parse(entry.startedAt);
  return Date.parse(entry.at);
}

function buildWeek(
  entries: readonly LogEntry[],
  day: Date,
  now: Date,
): JournalWeekDay[] {
  const today = startOfDay(now);
  const limit = new Date(today);
  limit.setDate(limit.getDate() - (MAX_STRIP_DAYS - 1));
  let first = new Date(today);
  first.setDate(first.getDate() - 6);
  const selected = startOfDay(day);
  if (selected < first) first = selected;
  for (const entry of entries) {
    const ms = entryStartMs(entry);
    if (!Number.isNaN(ms) && ms < first.getTime()) first = startOfDay(new Date(ms));
  }
  if (first < limit) first = limit;
  const week: JournalWeekDay[] = [];
  for (const d = new Date(first); d <= today; d.setDate(d.getDate() + 1)) {
    week.push({ key: dayKey(d), sleepMs: sleepMsForDay(entries, d, now) });
  }
  return week;
}

export function dayJournal(
  entries: readonly LogEntry[],
  day: Date,
  now: Date,
): DayJournal {
  const sleepBlocks = buildSleepBlocks(entries, day, now);
  const awakeGaps = buildAwakeGaps(sleepBlocks, day, now);
  const eventRows = buildEventRows(entries, day, now);
  const totals = buildTotals(entries, day, now, sleepBlocks);
  const week = buildWeek(entries, day, now);
  const nowMarker = isSameDay(day, now) ? { minute: minuteOfDay(now.getTime(), day) } : null;

  return {
    sleepBlocks,
    awakeGaps,
    eventRows,
    totals,
    week,
    now: nowMarker,
  };
}
