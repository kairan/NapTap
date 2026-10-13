import { dayJournal } from "./journal-layout.ts";
import type { DaybookEntry } from "./types.ts";
import { dayKey, isSameDay, startOfDay } from "../lib/time.ts";

export type WeekColumn = {
  key: string;
  today: boolean;
  sleepBlocks: { startMinute: number; endMinute: number; open: boolean }[];
  sleepMs: number;
  feedMinutes: number[];
  diaperMinutes: number[];
};

export type WeekChart = {
  days: WeekColumn[];
  averageSleepMs: number | null;
};

function weekDaysEndingOn(now: Date): Date[] {
  const end = startOfDay(now);
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const day = new Date(end);
    day.setDate(day.getDate() - (6 - i));
    days.push(day);
  }
  return days;
}

export function weekChart(entries: readonly DaybookEntry[], now: Date): WeekChart {
  const days = weekDaysEndingOn(now).map((day) => {
    const journal = dayJournal(entries, day, now);
    const today = isSameDay(day, now);
    return {
      key: dayKey(day),
      today,
      sleepBlocks: journal.sleepBlocks.map(({ startMinute, endMinute, open }) => ({
        startMinute,
        endMinute,
        open,
      })),
      sleepMs: journal.totals.sleepMs,
      feedMinutes: journal.eventRows
        .filter((row) => row.kind === "breast")
        .map((row) => row.minute),
      diaperMinutes: journal.eventRows
        .filter((row) => row.kind === "diaper")
        .map((row) => row.minute),
    };
  });

  // A day with feeds or diapers but no sleep is a logged day, so it pulls the average
  // down. A day with nothing logged is a gap in the log and stays out.
  const loggedDays = days.filter(
    (column) =>
      column.sleepMs > 0 ||
      column.sleepBlocks.length > 0 ||
      column.feedMinutes.length > 0 ||
      column.diaperMinutes.length > 0,
  );
  const averageSleepMs =
    loggedDays.length === 0 || loggedDays.every((column) => column.sleepMs === 0)
      ? null
      : loggedDays.reduce((sum, column) => sum + column.sleepMs, 0) / loggedDays.length;

  return { days, averageSleepMs };
}
