import { eventRowTitle, sleepEntryTitle } from "@/naptap/domain/event-title.ts";
import { sideLetter, t } from "@/naptap/i18n.ts";
import type { JournalEventRow, JournalSleepBlock } from "@/naptap/domain/journal-layout.ts";
import { formatClock, formatSummaryDuration, isSameDay } from "@/naptap/domain/time.ts";
import type { LogEntry, EventIcon, EventType, Locale } from "@/naptap/domain/types.ts";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { dateLine } from "@/naptap/domain/view.ts";

export function napNoun(locale: Locale, count: number): string {
  return t(locale, count === 1 ? "journal.napNoun" : "journal.napsNoun");
}

export function nightSleepNoun(locale: Locale, count: number): string {
  return t(locale, count === 1 ? "journal.nightSleepNoun" : "journal.nightSleepsNoun");
}

export function feedNoun(locale: Locale, count: number): string {
  return t(locale, count === 1 ? "journal.feedNoun" : "journal.feedsNoun");
}

export function registerOrbLabel(locale: Locale, kind: "sleep" | "breast") {
  return t(locale, `orb.${kind}`);
}

export function registerTitleLabel(locale: Locale, kind: "diaper" | "medicine" | "health") {
  return t(locale, `${kind}.title`);
}

export function monthLabel(day: Date, locale: Locale): string {
  return day
    .toLocaleDateString(locale === "pt" ? "pt-PT" : "en", { month: "short" })
    .replace(".", "");
}

export function fullDateLabel(day: Date, locale: Locale): string {
  return day.toLocaleDateString(locale === "pt" ? "pt-PT" : "en", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

const PT_WEEKDAY = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const EN_WEEKDAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function weekdayNames(locale: Locale): string[] {
  return locale === "pt" ? PT_WEEKDAY : EN_WEEKDAY;
}

export function journalTitle(day: Date, now: Date, locale: Locale): { title: string; today: boolean } {
  const line = dateLine(day, now, locale);
  const todayLabel = t(locale, "date.today");
  if (isSameDay(day, now) && line.startsWith(`${todayLabel},`)) {
    return { title: line.slice(todayLabel.length + 1).trim(), today: true };
  }
  return { title: line, today: false };
}

export function sleepBlockLabel(
  entries: readonly LogEntry[],
  block: JournalSleepBlock,
  locale: Locale,
): string {
  const entry = entries.find((item) => item.id === block.id);
  if (entry?.kind === "sleep") return sleepEntryTitle(block.open, entry, locale);
  return block.label === "soneca" ? t(locale, "journal.nap") : t(locale, "journal.night");
}

// The block draws as little as its height allows; this name always carries all of it.
export function sleepAriaName(
  entries: readonly LogEntry[],
  block: JournalSleepBlock,
  locale: Locale,
): string {
  const label = sleepBlockLabel(entries, block, locale);
  const start = new Date(block.startMs);
  const end = new Date(block.endMs);
  const spanMs = block.endMs - block.startMs;
  const span = spanMs > 0 ? `, ${formatSummaryDuration(spanMs)}` : "";
  if (block.open) {
    return `${label}, ${formatClock(start)}, ${t(locale, "timer.inProgress")}${span}`;
  }
  return `${label}, ${formatClock(start)} – ${formatClock(end)}${span}`;
}

export function rowTitle(
  entries: readonly LogEntry[],
  eventTypes: EventType[],
  row: JournalEventRow,
  locale: Locale,
): string {
  return eventRowTitle(
    entries.find((item) => item.id === row.id),
    row.kind,
    row.typeId,
    locale,
    eventTypes,
  );
}

export function rowIcon(eventTypes: EventType[], row: JournalEventRow): EventIcon {
  return row.kind === "custom"
    ? (eventTypes.find((type) => type.id === row.typeId)?.icon ?? "star")
    : "star";
}

export function rowColor(eventTypes: EventType[], row: JournalEventRow): string {
  return row.kind === "custom"
    ? colorClass(eventTypes.find((type) => type.id === row.typeId))
    : "";
}

// The block is narrow and its heart already says feed, so a feed shows only the side it ended
// on; the accessible name keeps the whole title.
export function spanFace(
  entries: readonly LogEntry[],
  row: JournalEventRow,
  title: string,
  locale: Locale,
): string {
  const entry = entries.find((item) => item.id === row.id);
  if (entry?.kind !== "breast") return title;
  const side = entry.runs[entry.runs.length - 1]?.side;
  return side ? sideLetter(side, locale) : title;
}

// A feed counts its sides, so a pause is left out, as in the day's total, and only the part of
// each side inside the block: a feed past midnight is cut at the day's end like its clocks.
// A timer runs straight.
export function spanMs(entries: readonly LogEntry[], row: JournalEventRow, now: number): number {
  const entry = entries.find((item) => item.id === row.id);
  const endMs = row.endMs ?? row.atMs;
  if (entry?.kind === "breast") {
    let total = 0;
    for (const run of entry.runs) {
      const runStart = Math.max(Date.parse(run.startedAt), row.atMs);
      const runEnd = Math.min(run.endedAt ? Date.parse(run.endedAt) : now, endMs);
      total += Math.max(0, runEnd - runStart);
    }
    return total;
  }
  return Math.max(0, (row.endMs ?? row.atMs) - row.atMs);
}

export function spanAriaName(
  row: JournalEventRow,
  title: string,
  lengthLabel: string,
  locale: Locale,
): string {
  const start = new Date(row.atMs);
  const end = new Date(row.endMs ?? row.atMs);
  const span = lengthLabel ? `, ${lengthLabel}` : "";
  return row.open
    ? `${title}, ${formatClock(start)}, ${t(locale, "timer.inProgress")}${span}`
    : `${title}, ${formatClock(start)} – ${formatClock(end)}${span}`;
}
