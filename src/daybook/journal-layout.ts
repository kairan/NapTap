import { dayKey, isSameDay, startOfDay } from "../lib/time.ts";
import { sideTotals } from "./log.ts";
import type { BreastEntry, DaybookEntry } from "./types.ts";

export type JournalSleepLabel = "soneca" | "noite";

export type JournalSleepBlock = {
  id: string;
  label: JournalSleepLabel;
  startMinute: number;
  endMinute: number;
  open: boolean;
};

export type JournalAwakeGap = {
  startMinute: number;
  endMinute: number;
  toNow: boolean;
};

export type JournalEventKind = "breast" | "diaper" | "medicine" | "health" | "custom";

export type JournalEventRow = {
  id: string;
  kind: JournalEventKind;
  typeId?: string;
  minute: number;
  endMinute: number | null;
  open?: boolean;
};

export type JournalTotals = {
  sleepMs: number;
  sleepCount: number;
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

export function sleepLabelFromStartedAt(startedAt: string): JournalSleepLabel {
  const hour = new Date(startedAt).getHours();
  if (hour >= 7 && hour <= 18) return "soneca";
  return "noite";
}

function entryEndMs(entry: DaybookEntry, now: Date): number {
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
  entry: Extract<DaybookEntry, { kind: "sleep" }>,
  day: Date,
  now: Date,
): { block: JournalSleepBlock; durationMs: number } | null {
  const dayStart = startOfDay(day);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const rawStart = Date.parse(entry.startedAt);
  const startMs = Math.max(rawStart, dayStart.getTime());
  const endMs = Math.min(entryEndMs(entry, now), dayEnd.getTime());
  // A sleep started this very tick is already running, though it has no length yet.
  if (startMs >= dayEnd.getTime()) return null;
  if (endMs < startMs || (endMs === startMs && entry.endedAt !== null)) return null;
  const dayStartMs = dayStart.getTime();
  const open =
    entry.endedAt === null &&
    now.getTime() >= dayStartMs &&
    now.getTime() < dayEnd.getTime();
  // The pause has no place on the bar, so the day gets its share of it.
  const wholeMs = entryEndMs(entry, now) - rawStart;
  const pausedMs =
    wholeMs > 0 ? Math.min(entry.pausedMs ?? 0, wholeMs) * ((endMs - startMs) / wholeMs) : 0;
  return {
    block: {
      id: entry.id,
      label: sleepLabelFromStartedAt(entry.startedAt),
      startMinute: (startMs - dayStartMs) / 60_000,
      endMinute: (endMs - dayStartMs) / 60_000,
      open,
    },
    durationMs: endMs - startMs - pausedMs,
  };
}

/** How much of a sleep the given day holds, less that day's share of its pause. */
export function sleepShareMs(
  entry: Extract<DaybookEntry, { kind: "sleep" }>,
  day: Date,
  now: Date,
): number {
  return clipSleepBlock(entry, day, now)?.durationMs ?? 0;
}

function sleepMsForDay(entries: readonly DaybookEntry[], day: Date, now: Date): number {
  let total = 0;
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    const clipped = clipSleepBlock(entry, day, now);
    if (clipped) total += clipped.durationMs;
  }
  return total;
}

function buildSleepBlocks(
  entries: readonly DaybookEntry[],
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
    if (a.block.startMinute !== b.block.startMinute) {
      return a.block.startMinute - b.block.startMinute;
    }
    return a.order - b.order;
  });
  return blocks.map((item) => item.block);
}

function gapsBetween(
  blocks: readonly JournalSleepBlock[],
): JournalAwakeGap[] {
  const gaps: JournalAwakeGap[] = [];
  for (let i = 0; i < blocks.length - 1; i++) {
    const start = blocks[i].endMinute;
    const end = blocks[i + 1].startMinute;
    if (end - start >= MIN_AWAKE_GAP_MINUTES) {
      gaps.push({ startMinute: start, endMinute: end, toNow: false });
    }
  }
  return gaps;
}

function asleepAt(blocks: readonly JournalSleepBlock[], nowMinute: number): boolean {
  return blocks.some(
    (block) =>
      (block.open && block.startMinute <= nowMinute && nowMinute <= block.endMinute) ||
      (block.startMinute <= nowMinute && nowMinute < block.endMinute),
  );
}

function buildAwakeGaps(
  blocks: readonly JournalSleepBlock[],
  day: Date,
  now: Date,
): JournalAwakeGap[] {
  const sorted = [...blocks].sort((a, b) => a.startMinute - b.startMinute);
  if (!isSameDay(day, now)) return gapsBetween(sorted);

  const nowMinute = (now.getTime() - startOfDay(day).getTime()) / 60_000;
  const started = sorted.filter((block) => block.startMinute <= nowMinute);
  const gaps = gapsBetween(started);

  if (!asleepAt(blocks, nowMinute)) {
    let gapStart = 0;
    for (const block of blocks) {
      if (block.endMinute <= nowMinute && block.endMinute > gapStart) {
        gapStart = block.endMinute;
      }
    }
    if (nowMinute - gapStart >= MIN_AWAKE_GAP_MINUTES) {
      gaps.push({ startMinute: gapStart, endMinute: nowMinute, toNow: true });
    }
  }

  return gaps;
}

function breastRow(
  entry: BreastEntry,
  day: Date,
  now: Date,
): JournalEventRow | null {
  const dayStart = startOfDay(day);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const start = new Date(entry.startedAt);
  if (!isSameDay(start, day)) return null;
  const dayStartMs = dayStart.getTime();
  const minute = (start.getTime() - dayStartMs) / 60_000;
  const endMs = Math.min(entryEndMs(entry, now), dayEnd.getTime());
  const endMinute = Math.max(minute, (endMs - dayStartMs) / 60_000);
  const open =
    entry.endedAt === null && isSameDay(now, day);
  return {
    id: entry.id,
    kind: "breast",
    minute,
    endMinute,
    ...(open ? { open: true } : {}),
  };
}

function customTimerRow(
  entry: Extract<DaybookEntry, { kind: "custom"; mode: "timer" }>,
  day: Date,
  now: Date,
): JournalEventRow | null {
  const dayStartMs = startOfDay(day).getTime();
  // Same fixed 24h window as customTimerMark, not the next local midnight.
  const dayEnd = dayStartMs + 86_400_000;
  const rawStart = Date.parse(entry.startedAt);
  const rawEnd = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
  if (rawEnd <= dayStartMs || rawStart >= dayEnd) return null;
  const startMs = Math.max(rawStart, dayStartMs);
  const endMs = Math.min(rawEnd, dayEnd);
  // A timer started this very second has no length yet but is already a row, as a sleep is.
  if (endMs < startMs || (endMs === startMs && entry.endedAt !== null)) return null;
  const open =
    entry.endedAt === null && now.getTime() >= dayStartMs && now.getTime() < dayEnd;
  return {
    id: entry.id,
    kind: "custom",
    typeId: entry.typeId,
    minute: (startMs - dayStartMs) / 60_000,
    endMinute: (endMs - dayStartMs) / 60_000,
    ...(open ? { open: true } : {}),
  };
}

function buildEventRows(
  entries: readonly DaybookEntry[],
  day: Date,
  now: Date,
): JournalEventRow[] {
  const rows: { row: JournalEventRow; order: number }[] = [];
  let order = 0;
  const dayStart = startOfDay(day);
  const dayStartMs = dayStart.getTime();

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
    const minute = (at.getTime() - dayStartMs) / 60_000;
    if (entry.kind === "custom") {
      rows.push({
        row: {
          id: entry.id,
          kind: "custom",
          typeId: entry.typeId,
          minute,
          endMinute: null,
        },
        order,
      });
    } else {
      rows.push({
        row: {
          id: entry.id,
          kind: entry.kind,
          minute,
          endMinute: null,
        },
        order,
      });
    }
    order += 1;
  }

  rows.sort((a, b) => {
    if (a.row.minute !== b.row.minute) return a.row.minute - b.row.minute;
    return a.order - b.order;
  });
  return rows.map((item) => item.row);
}

function buildTotals(
  entries: readonly DaybookEntry[],
  day: Date,
  now: Date,
  sleepBlocks: readonly JournalSleepBlock[],
): JournalTotals {
  let sleepMs = 0;
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    const clipped = clipSleepBlock(entry, day, now);
    if (clipped) sleepMs += clipped.durationMs;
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

  return {
    sleepMs,
    sleepCount: sleepBlocks.length,
    feedMs,
    feedCount,
    diaperCount,
  };
}

// The strip scrolls, so it runs from the first logged day (or the selected one, if older) up to
// today, at least a week, and no further back than this.
const MAX_STRIP_DAYS = 120;

function entryStartMs(entry: DaybookEntry): number {
  if (entry.kind === "custom" && entry.mode === "instant") return Date.parse(entry.at);
  if ("startedAt" in entry) return Date.parse(entry.startedAt);
  return Date.parse(entry.at);
}

function buildWeek(
  entries: readonly DaybookEntry[],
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
  entries: readonly DaybookEntry[],
  day: Date,
  now: Date,
): DayJournal {
  const sleepBlocks = buildSleepBlocks(entries, day, now);
  const awakeGaps = buildAwakeGaps(sleepBlocks, day, now);
  const eventRows = buildEventRows(entries, day, now);
  const totals = buildTotals(entries, day, now, sleepBlocks);
  const week = buildWeek(entries, day, now);
  const dayStartMs = startOfDay(day).getTime();
  const nowMarker = isSameDay(day, now)
    ? { minute: (now.getTime() - dayStartMs) / 60_000 }
    : null;

  return {
    sleepBlocks,
    awakeGaps,
    eventRows,
    totals,
    week,
    now: nowMarker,
  };
}
