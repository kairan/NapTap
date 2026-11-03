import { dayKey, isSameDay, startOfDay } from "../lib/time.ts";
import { sideLetter, t, type MessageKey } from "./i18n.ts";
import { dayEndMs, minuteOfDay } from "./journal-layout.ts";
import { sideTotals, sleepActiveMs } from "./log.ts";
import {
  ageParts,
  dateLine as formatDateLine,
  formatAgo,
  formatClock,
  formatDayStamp,
  formatDuration,
  weekOfLife,
} from "./time.ts";
import type {
  ActivityKind,
  BabyProfile,
  BreastEntry,
  DaybookEntry,
  EventType,
  Locale,
  Measure,
} from "./types.ts";

export type HomeRow = {
  id: string;
  kind: ActivityKind | "custom";
  typeId?: string;
  open: boolean;
  timeLabel: string;
  valueLabel: string;
  nameLabel: string;
};

export type SummaryLine = {
  kind: ActivityKind | "custom";
  typeId?: string;
  count: number;
  totalLabel: string;
  detailLabel: string;
};

export type StripBar = {
  kind: "sleep";
  startMinute: number;
  endMinute: number;
  open: boolean;
  icon: boolean;
};

/** The type's colour as a spread, so a mark of a white type carries no color key. */
function colorOf(eventTypes: EventType[], typeId: string): Pick<StripMark, "color"> {
  const color = eventTypes.find((type) => type.id === typeId)?.color;
  return color ? { color } : {};
}

export type StripMark = {
  kind: ActivityKind | "custom";
  typeId?: string;
  icon?: EventType["icon"];
  color?: EventType["color"];
  minute: number;
  endMinute: number | null;
  open?: boolean;
};

export type StripDay = {
  key: string;
  weekday: string;
  bars: StripBar[];
  marks: StripMark[];
};

const PT_WEEKDAYS = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];

const EN_WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function entryStart(entry: DaybookEntry): Date {
  if (entry.kind === "sleep" || entry.kind === "breast") {
    return new Date(entry.startedAt);
  }
  if (entry.kind === "custom" && entry.mode === "timer") {
    return new Date(entry.startedAt);
  }
  return new Date(entry.at);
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

function isOpen(entry: DaybookEntry): boolean {
  if (entry.kind === "custom") return entry.mode === "timer" && entry.endedAt === null;
  return (entry.kind === "sleep" || entry.kind === "breast") && entry.endedAt === null;
}

function onDay(entry: DaybookEntry, day: Date, now: Date): boolean {
  const dayStart = startOfDay(day);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  return (
    entryStart(entry).getTime() < dayEnd.getTime() &&
    entryEndMs(entry, now) >= dayStart.getTime()
  );
}

function formatTimeRange(start: Date, end: Date, day: Date, locale: Locale): string {
  const endText = formatClock(end);
  if (isSameDay(start, day)) return `${formatClock(start)} - ${endText}`;
  return `${formatDayStamp(start, locale)}, ${formatClock(start)} - ${endText}`;
}

function customTimerMark(
  entry: Extract<DaybookEntry, { kind: "custom"; mode: "timer" }>,
  day: Date,
  now: Date,
  eventTypes: EventType[],
): StripMark | null {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = dayEndMs(day);
  const rawStart = Date.parse(entry.startedAt);
  const rawEnd = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
  if (rawEnd <= dayStart || rawStart >= dayEnd) return null;
  const startMs = Math.max(rawStart, dayStart);
  const endMs = Math.min(rawEnd, dayEnd);
  if (endMs <= startMs) return null;
  const open =
    entry.endedAt === null &&
    now.getTime() >= dayStart &&
    now.getTime() < dayEnd;
  const minute = minuteOfDay(startMs, day);
  return {
    kind: "custom",
    typeId: entry.typeId,
    icon: eventTypes.find((type) => type.id === entry.typeId)?.icon ?? "star",
    ...colorOf(eventTypes, entry.typeId),
    minute,
    endMinute: Math.max(minute, minuteOfDay(endMs, day)),
    ...(open ? { open: true } : {}),
  };
}

function weekdayLabel(day: Date, locale: Locale): string {
  const labels = locale === "pt" ? PT_WEEKDAYS : EN_WEEKDAYS;
  return labels[day.getDay()];
}

export function parseDayKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function latestCompletedEntry(
  entries: DaybookEntry[],
  kind: ActivityKind,
): DaybookEntry | null {
  let latest: DaybookEntry | null = null;
  let latestMs = -1;
  for (const entry of entries) {
    if (entry.kind !== kind || isOpen(entry)) continue;
    const endMs = entryEndMs(entry, new Date(0));
    if (endMs > latestMs) {
      latest = entry;
      latestMs = endMs;
    }
  }
  return latest;
}

function breastSideLabel(entry: BreastEntry, locale: Locale): string {
  const totals = sideTotals(entry, new Date(entry.endedAt ?? entry.startedAt));
  const left = formatDuration(totals.left, locale);
  const right = formatDuration(totals.right, locale);
  if (totals.left > 0 && totals.right > 0) {
    return `${t(locale, "breast.sideLeft")}: ${left}, ${t(locale, "breast.sideRight")}: ${right}`;
  }
  if (totals.right > 0) {
    return `${t(locale, "breast.sideRight")}: ${right}`;
  }
  return `${t(locale, "breast.sideLeft")}: ${left}`;
}

export function medicineValueLabel(
  amount: number,
  unit: "drops" | "ml",
  locale: Locale,
): string {
  const unitLabel = t(locale, unit === "drops" ? "unit.drops" : "unit.ml");
  return `${amount} ${unitLabel}`;
}

/** "120 ml", "3.5 kg": an amount logged on a custom entry. */
export function measureLabel(measure: Measure, locale: Locale): string {
  return `${measure.value} ${t(locale, `unit.${measure.unit}` satisfies MessageKey)}`;
}

function diaperValueLabel(
  condition: "wet" | "dirty" | "both",
  locale: Locale,
): string {
  if (condition === "wet") return t(locale, "diaper.wet");
  if (condition === "dirty") return t(locale, "diaper.dirty");
  return t(locale, "diaper.both");
}

const STRIP_ICON_MINUTES = 55;

function sleepBarsForDay(
  entry: Extract<DaybookEntry, { kind: "sleep" }>,
  day: Date,
  now: Date,
): StripBar[] {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = dayEndMs(day);
  const rawStart = Date.parse(entry.startedAt);
  const startMs = Math.max(rawStart, dayStart);
  const endMs = Math.min(entryEndMs(entry, now), dayEnd);
  if (endMs <= startMs) return [];
  const startMinute = minuteOfDay(startMs, day);
  const endMinute = Math.max(startMinute, minuteOfDay(endMs, day));
  const open = entry.endedAt === null && now.getTime() >= dayStart && now.getTime() < dayEnd;
  const icon =
    open || (startMs === rawStart && endMinute - startMinute >= STRIP_ICON_MINUTES);
  return [{ kind: "sleep", startMinute, endMinute, open, icon }];
}

function buildStripDay(
  key: string,
  entries: DaybookEntry[],
  now: Date,
  locale: Locale,
  eventTypes: EventType[],
): StripDay {
  const day = parseDayKey(key);
  const bars: StripBar[] = [];
  const marks: StripMark[] = [];
  for (const entry of entries) {
    if (entry.kind === "sleep") {
      bars.push(...sleepBarsForDay(entry, day, now));
      continue;
    }
    if (entry.kind === "custom" && entry.mode === "timer") {
      const mark = customTimerMark(entry, day, now, eventTypes);
      if (mark) marks.push(mark);
      continue;
    }
    const start = entryStart(entry);
    if (!isSameDay(start, day)) continue;
    const minute = minuteOfDay(start.getTime(), day);
    if (entry.kind === "breast") {
      marks.push({
        kind: "breast",
        minute,
        endMinute: Math.max(minute, minuteOfDay(entryEndMs(entry, now), day)),
      });
      continue;
    }
    if (entry.kind === "custom") {
      marks.push({
        kind: "custom",
        typeId: entry.typeId,
        icon: eventTypes.find((type) => type.id === entry.typeId)?.icon ?? "star",
        ...colorOf(eventTypes, entry.typeId),
        minute,
        endMinute: null,
      });
      continue;
    }
    marks.push({ kind: entry.kind, minute, endMinute: null });
  }
  return {
    key,
    weekday: weekdayLabel(day, locale),
    bars,
    marks,
  };
}

export function ageLine(baby: BabyProfile, now: Date, locale: Locale): string {
  if (!baby.birthDate) return t(locale, "age.setBirthDate");
  const parts = ageParts(baby.birthDate, now);
  if (!parts) return t(locale, "age.setBirthDate");
  const week = weekOfLife(baby.birthDate, now);
  return `${t(locale, "age.label")}: ${parts.months}m ${parts.days}d (${t(locale, "age.weekAbbrev")} ${week})`;
}

export function ageLineLong(baby: BabyProfile, now: Date, locale: Locale): string {
  if (!baby.birthDate) return t(locale, "age.setBirthDate");
  const parts = ageParts(baby.birthDate, now);
  if (!parts) return t(locale, "age.setBirthDate");
  const week = weekOfLife(baby.birthDate, now);
  if (locale === "pt") {
    return `${parts.months} meses e ${parts.days} dias · semana ${week}`;
  }
  return `${parts.months} months ${parts.days} days · week ${week}`;
}

// How long ago the latest finished sleep or feed ended, for the panel that starts the next
// one. A feed also names the side it ended on, which is where the next one is suggested from.
export function lastRunLabel(
  entries: DaybookEntry[],
  kind: "sleep" | "breast",
  now: Date,
  locale: Locale,
): { ago: string; side: string | null } | null {
  // One that ends after now has not happened yet (a stored end past the clock, the sample day).
  const latest = latestCompletedEntry(
    entries.filter(
      (entry) =>
        entry.kind === kind && !isOpen(entry) && entryEndMs(entry, now) <= now.getTime(),
    ),
    kind,
  );
  if (!latest) return null;
  const ago = formatAgo(now.getTime() - entryEndMs(latest, now), locale);
  if (latest.kind !== "breast") return { ago, side: null };
  const side = latest.runs[latest.runs.length - 1]?.side;
  return { ago, side: side ? sideLetter(side, locale) : null };
}

// How long ago a custom type last happened: a timer by when it ended, an instant by when it was.
export function lastCustomAgo(
  entries: DaybookEntry[],
  typeId: string,
  now: Date,
  locale: Locale,
): string | null {
  let latestMs = -Infinity;
  for (const entry of entries) {
    if (entry.kind !== "custom" || entry.typeId !== typeId) continue;
    const atMs =
      entry.mode === "instant"
        ? Date.parse(entry.at)
        : entry.endedAt
          ? Date.parse(entry.endedAt)
          : NaN;
    if (Number.isNaN(atMs) || atMs > now.getTime()) continue;
    if (atMs > latestMs) latestMs = atMs;
  }
  if (latestMs === -Infinity) return null;
  return formatAgo(now.getTime() - latestMs, locale);
}

export function dateLine(day: Date, now: Date, locale: Locale): string {
  return formatDateLine(day, now, locale);
}

export function homeRows(
  entries: DaybookEntry[],
  day: Date,
  now: Date,
  locale: Locale,
  eventTypes: EventType[] = [],
): HomeRow[] {
  const visible = entries.filter((entry) => onDay(entry, day, now));
  const openRows = visible
    .filter(isOpen)
    .sort((a, b) => entryStart(b).getTime() - entryStart(a).getTime())
    .map((entry) => toHomeRow(entry, day, now, locale, eventTypes));
  const completedRows = visible
    .filter((entry) => !isOpen(entry))
    .sort((a, b) => entryStart(b).getTime() - entryStart(a).getTime())
    .map((entry) => toHomeRow(entry, day, now, locale, eventTypes));
  return [...openRows, ...completedRows];
}

function toHomeRow(
  entry: DaybookEntry,
  day: Date,
  now: Date,
  locale: Locale,
  eventTypes: EventType[],
): HomeRow {
  const start = entryStart(entry);
  if (entry.kind === "sleep") {
    const end = entry.endedAt ? new Date(entry.endedAt) : now;
    return {
      id: entry.id,
      kind: entry.kind,
      open: entry.endedAt === null,
      timeLabel: entry.endedAt
        ? formatTimeRange(start, end, day, locale)
        : formatClock(start),
      valueLabel: formatDuration(sleepActiveMs(entry, now), locale),
      nameLabel: "",
    };
  }
  if (entry.kind === "breast") {
    const end = entry.endedAt ? new Date(entry.endedAt) : null;
    return {
      id: entry.id,
      kind: entry.kind,
      open: entry.endedAt === null,
      timeLabel: end ? formatTimeRange(start, end, day, locale) : formatClock(start),
      valueLabel: entry.endedAt
        ? breastSideLabel(entry, locale)
        : t(locale, "timer.inProgress"),
      nameLabel: "",
    };
  }
  if (entry.kind === "medicine") {
    return {
      id: entry.id,
      kind: entry.kind,
      open: false,
      timeLabel: formatClock(start),
      valueLabel: medicineValueLabel(entry.amount, entry.unit, locale),
      nameLabel: entry.name,
    };
  }
  if (entry.kind === "diaper") {
    return {
      id: entry.id,
      kind: entry.kind,
      open: false,
      timeLabel: formatClock(start),
      valueLabel: diaperValueLabel(entry.condition, locale),
      nameLabel: "",
    };
  }
  if (entry.kind === "health") {
    return {
      id: entry.id,
      kind: entry.kind,
      open: false,
      timeLabel: formatClock(start),
      valueLabel: "",
      nameLabel: entry.title,
    };
  }
  const nameLabel = eventTypes.find((type) => type.id === entry.typeId)?.name ?? "";
  if (entry.mode === "timer") {
    const end = entry.endedAt ? new Date(entry.endedAt) : null;
    return {
      id: entry.id,
      kind: "custom",
      typeId: entry.typeId,
      open: entry.endedAt === null,
      timeLabel: end ? formatTimeRange(start, end, day, locale) : formatClock(start),
      valueLabel: entry.endedAt
        ? [formatDuration(end!.getTime() - start.getTime(), locale), entry.amount ? measureLabel(entry.amount, locale) : ""]
            .filter(Boolean)
            .join(" · ")
        : t(locale, "timer.inProgress"),
      nameLabel,
    };
  }
  return {
    id: entry.id,
    kind: "custom",
    typeId: entry.typeId,
    open: false,
    timeLabel: formatClock(start),
    valueLabel: entry.amount ? measureLabel(entry.amount, locale) : entry.note,
    nameLabel,
  };
}

export function kindFilterKey(item: { kind: string; typeId?: string }): string {
  if (item.kind === "custom" && item.typeId) return `custom:${item.typeId}`;
  return item.kind;
}

export function applyKindFilter<T extends { kind: string; typeId?: string }>(
  items: T[],
  selected: readonly string[],
): T[] {
  if (selected.length === 0) return items;
  return items.filter((item) => selected.includes(kindFilterKey(item)));
}

export function filterStripDay(day: StripDay, selected: readonly string[]): StripDay {
  if (selected.length === 0) return day;
  return {
    ...day,
    bars: applyKindFilter(day.bars, selected),
    marks: applyKindFilter(day.marks, selected),
  };
}

export function dayBounds(
  entries: DaybookEntry[],
  now: Date,
): { first: string; last: string } {
  const last = dayKey(now);
  if (entries.length === 0) return { first: last, last };
  let earliestMs = Infinity;
  for (const entry of entries) {
    const startMs = entryStart(entry).getTime();
    if (startMs < earliestMs) earliestMs = startMs;
  }
  let first = dayKey(new Date(earliestMs));
  if (first > last) first = last;
  return { first, last };
}

export function timelineDays(
  entries: DaybookEntry[],
  now: Date,
  filter: string,
  pinnedDay: string | null,
  locale: Locale = "pt",
  eventTypes: EventType[] = [],
): StripDay[] {
  const todayKey = dayKey(now);
  const focusKey =
    pinnedDay && pinnedDay <= todayKey ? pinnedDay : todayKey;
  const focusMs = parseDayKey(focusKey).getTime();
  const keys = new Set<string>();
  keys.add(focusKey);
  for (const entry of entries) {
    keys.add(dayKey(entryStart(entry)));
    if (
      entry.kind === "sleep" ||
      entry.kind === "breast" ||
      (entry.kind === "custom" && entry.mode === "timer")
    ) {
      const end = entry.endedAt ? new Date(entry.endedAt) : now;
      keys.add(dayKey(end));
    }
  }
  const sortedKeys = [...keys]
    .filter((key) => parseDayKey(key).getTime() <= focusMs)
    .sort((a, b) => parseDayKey(b).getTime() - parseDayKey(a).getTime());
  const selected = filter === "all" ? [] : [filter];
  return sortedKeys
    .map((key) =>
      filterStripDay(buildStripDay(key, entries, now, locale, eventTypes), selected),
    )
    .filter(
      (day) =>
        day.key === focusKey || day.bars.length > 0 || day.marks.length > 0,
    );
}
