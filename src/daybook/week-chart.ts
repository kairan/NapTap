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
  // The mean over the days that have sleep logged, and how many days that is. Null and 0 when
  // none of the seven does: there is nothing to average, so no number is made up.
  averageSleepMs: number | null;
  averageDays: number;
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

  // Only a day with sleep in it counts. A day with nothing, or with feeds and diapers but no
  // sleep, is a day the sleep was not logged, and counting it as zero would understate the rest.
  const sleepDays = days.filter((column) => column.sleepMs > 0);
  const averageSleepMs =
    sleepDays.length === 0
      ? null
      : sleepDays.reduce((sum, column) => sum + column.sleepMs, 0) / sleepDays.length;

  return { days, averageSleepMs, averageDays: sleepDays.length };
}
// tmp
