import { dayKey, isSameDay, startOfDay } from "../lib/time.ts";
import { sideLetter, t } from "./i18n.ts";
import { activeSide, sideTotals } from "./log.ts";
import {
  ageParts,
  dateLine as formatDateLine,
  formatAgo,
  formatClock,
  formatDayStamp,
  formatDuration,
  formatSummaryDuration,
  weekOfLife,
} from "./time.ts";
import type {
  ActivityKind,
  BabyProfile,
  BreastEntry,
  DaybookEntry,
  Locale,
} from "./types.ts";

export type HomeRow = {
  id: string;
  kind: ActivityKind;
  open: boolean;
  timeLabel: string;
  valueLabel: string;
  nameLabel: string;
  sun: boolean;
  night: boolean;
};

export type SummaryLine = {
  kind: ActivityKind;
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

export type StripMark = {
  kind: ActivityKind;
  minute: number;
  endMinute: number | null;
};

export type StripDay = {
  key: string;
  weekday: string;
  bars: StripBar[];
  marks: StripMark[];
};

const KIND_ORDER: ActivityKind[] = [
  "sleep",
  "breast",
  "medicine",
  "diaper",
  "health",
];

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
  if (entry.kind === "medicine" || entry.kind === "diaper" || entry.kind === "health") {
    return new Date(entry.at);
  }
  return new Date(entry.startedAt);
}

function entryEndMs(entry: DaybookEntry, now: Date): number {
  if (entry.kind === "sleep" || entry.kind === "breast") {
    return entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
  }
  return Date.parse(entry.at);
}

function isOpen(entry: DaybookEntry): boolean {
  return (entry.kind === "sleep" || entry.kind === "breast") && entry.endedAt === null;
}

function sleepSun(start: Date): boolean {
  const hour = start.getHours();
  return hour >= 7 && hour <= 18;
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

function medicineValueLabel(
  amount: number,
  unit: "drops" | "ml",
  locale: Locale,
): string {
  const unitLabel = t(locale, unit === "drops" ? "unit.drops" : "unit.ml");
  return `${amount} ${unitLabel}`;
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
  const dayStart = startOfDay(day);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const rawStart = Date.parse(entry.startedAt);
  const startMs = Math.max(rawStart, dayStart.getTime());
  const endMs = Math.min(entryEndMs(entry, now), dayEnd.getTime());
  if (endMs <= startMs) return [];
  const startMinute = (startMs - dayStart.getTime()) / 60_000;
  const endMinute = (endMs - dayStart.getTime()) / 60_000;
  const open =
    entry.endedAt === null &&
    now.getTime() >= dayStart.getTime() &&
    now.getTime() < dayEnd.getTime();
  const icon =
    open || (startMs === rawStart && endMinute - startMinute >= STRIP_ICON_MINUTES);
  return [{ kind: "sleep", startMinute, endMinute, open, icon }];
}

function buildStripDay(
  key: string,
  entries: DaybookEntry[],
  now: Date,
  locale: Locale,
): StripDay {
  const day = parseDayKey(key);
  const bars: StripBar[] = [];
  const marks: StripMark[] = [];
  const dayStart = startOfDay(day);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  for (const entry of entries) {
    if (entry.kind === "sleep") {
      bars.push(...sleepBarsForDay(entry, day, now));
      continue;
    }
    const start = entryStart(entry);
    if (!isSameDay(start, day)) continue;
    const minute = (start.getTime() - dayStart.getTime()) / 60_000;
    if (entry.kind === "breast") {
      const endMs = Math.min(entryEndMs(entry, now), dayEnd.getTime());
      marks.push({
        kind: "breast",
        minute,
        endMinute: Math.max(minute, (endMs - dayStart.getTime()) / 60_000),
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

export function circleLabel(
  entries: DaybookEntry[],
  kind: ActivityKind,
  now: Date,
  locale: Locale,
): string | null {
  const ofKind = entries.filter((entry) => entry.kind === kind);
  if (ofKind.length === 0) return null;

  if (kind === "sleep") {
    const open = ofKind.find(
      (entry): entry is Extract<DaybookEntry, { kind: "sleep" }> =>
        entry.kind === "sleep" && entry.endedAt === null,
    );
    if (open) {
      return formatDuration(now.getTime() - Date.parse(open.startedAt), locale);
    }
    const latest = latestCompletedEntry(ofKind, kind);
    if (!latest) return null;
    return formatAgo(now.getTime() - entryEndMs(latest, now), locale);
  }

  if (kind === "breast") {
    const open = ofKind.find(
      (entry): entry is BreastEntry => entry.kind === "breast" && entry.endedAt === null,
    );
    if (open) {
      const side = activeSide(open) ?? open.runs[open.runs.length - 1]?.side;
      if (side) {
        const totals = sideTotals(open, now);
        return `${formatDuration(totals[side], locale)} (${sideLetter(side, locale)})`;
      }
    }
    const latest = latestCompletedEntry(ofKind, kind) as BreastEntry | null;
    if (!latest) return null;
    const lastRun = latest.runs[latest.runs.length - 1];
    const side = lastRun?.side ?? "left";
    return `${formatAgo(now.getTime() - entryEndMs(latest, now), locale)} (${sideLetter(side, locale)})`;
  }

  const latest = latestCompletedEntry(ofKind, kind);
  if (!latest) return null;
  return formatAgo(now.getTime() - entryEndMs(latest, now), locale);
}

export function dateLine(day: Date, now: Date, locale: Locale): string {
  return formatDateLine(day, now, locale);
}

export function predictionCopy(locale: Locale): { title: string; body: string } {
  return {
    title: t(locale, "prediction.title"),
    body: t(locale, "prediction.body"),
  };
}

export function todayCounts(
  entries: DaybookEntry[],
  now: Date,
): { kind: ActivityKind; count: number }[] {
  const counts = new Map<ActivityKind, number>();
  for (const kind of KIND_ORDER) counts.set(kind, 0);
  for (const entry of entries) {
    const start = entryStart(entry);
    if (!isSameDay(start, now)) continue;
    counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  }
  return KIND_ORDER.flatMap((kind) => {
    const count = counts.get(kind) ?? 0;
    return count > 0 ? [{ kind, count }] : [];
  });
}

export function homeRows(
  entries: DaybookEntry[],
  day: Date,
  now: Date,
  locale: Locale,
): HomeRow[] {
  const visible = entries.filter((entry) => onDay(entry, day, now));
  const openRows = visible
    .filter(isOpen)
    .sort((a, b) => entryStart(b).getTime() - entryStart(a).getTime())
    .map((entry) => toHomeRow(entry, day, now, locale));
  const completedRows = visible
    .filter((entry) => !isOpen(entry))
    .sort((a, b) => entryStart(b).getTime() - entryStart(a).getTime())
    .map((entry) => toHomeRow(entry, day, now, locale));
  return [...openRows, ...completedRows];
}

export function daySummary(
  entries: DaybookEntry[],
  day: Date,
  now: Date,
  locale: Locale,
): SummaryLine[] {
  const visible = entries.filter((entry) => onDay(entry, day, now));
  return KIND_ORDER.flatMap((kind): SummaryLine[] => {
    const ofKind = visible.filter((entry) => entry.kind === kind);
    if (ofKind.length === 0) return [];
    if (kind === "sleep") {
      const total = ofKind.reduce((sum, entry) => {
        if (entry.kind !== "sleep") return sum;
        const end = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
        return sum + Math.max(0, end - Date.parse(entry.startedAt));
      }, 0);
      return [
        {
          kind,
          count: ofKind.length,
          totalLabel: formatSummaryDuration(total),
          detailLabel: "",
        },
      ];
    }
    if (kind === "breast") {
      let left = 0;
      let right = 0;
      for (const entry of ofKind) {
        if (entry.kind !== "breast") continue;
        const totals = sideTotals(entry, entry.endedAt ? new Date(entry.endedAt) : now);
        left += totals.left;
        right += totals.right;
      }
      const parts: string[] = [];
      if (left > 0) {
        parts.push(`${t(locale, "breast.sideLeft")}: ${formatSummaryDuration(left)}`);
      }
      if (right > 0) {
        parts.push(`${t(locale, "breast.sideRight")}: ${formatSummaryDuration(right)}`);
      }
      return [
        {
          kind,
          count: ofKind.length,
          totalLabel: formatSummaryDuration(left + right),
          detailLabel: parts.join(" "),
        },
      ];
    }
    if (kind === "medicine") {
      const medicines = ofKind.filter(
        (entry): entry is Extract<DaybookEntry, { kind: "medicine" }> =>
          entry.kind === "medicine",
      );
      const units = new Set(medicines.map((entry) => entry.unit));
      const totalLabel =
        units.size === 1
          ? medicineValueLabel(
              medicines.reduce((sum, entry) => sum + entry.amount, 0),
              medicines[0].unit,
              locale,
            )
          : "";
      return [
        {
          kind,
          count: medicines.length,
          totalLabel,
          detailLabel: medicines.map((entry) => entry.name).join(", "),
        },
      ];
    }
    if (kind === "diaper") {
      return [{ kind, count: ofKind.length, totalLabel: "", detailLabel: "" }];
    }
    const titles = ofKind
      .filter((entry): entry is Extract<DaybookEntry, { kind: "health" }> => entry.kind === "health")
      .map((entry) => entry.title);
    return [
      {
        kind,
        count: ofKind.length,
        totalLabel: "",
        detailLabel: titles.join(", "),
      },
    ];
  });
}

function toHomeRow(entry: DaybookEntry, day: Date, now: Date, locale: Locale): HomeRow {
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
      valueLabel: entry.endedAt
        ? formatDuration(end.getTime() - start.getTime(), locale)
        : formatDuration(now.getTime() - start.getTime(), locale),
      nameLabel: "",
      sun: sleepSun(start),
      night: !sleepSun(start),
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
      sun: false,
      night: false,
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
      sun: false,
      night: false,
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
      sun: false,
      night: false,
    };
  }
  return {
    id: entry.id,
    kind: entry.kind,
    open: false,
    timeLabel: formatClock(start),
    valueLabel: "",
    nameLabel: entry.title,
    sun: false,
    night: false,
  };
}

export function stripDay(
  entries: DaybookEntry[],
  day: Date,
  now: Date,
  locale: Locale,
): StripDay {
  return buildStripDay(dayKey(day), entries, now, locale);
}

export function toggleKindFilter(
  selected: ActivityKind[],
  kind: ActivityKind,
): ActivityKind[] {
  if (selected.length === 0) return [kind];
  if (selected.includes(kind)) return selected.filter((k) => k !== kind);
  return [...selected, kind];
}

export function kindFilterActive(
  selected: ActivityKind[],
  kind: ActivityKind,
): boolean {
  return selected.length === 0 || selected.includes(kind);
}

export function applyKindFilter<T extends { kind: ActivityKind }>(
  items: T[],
  selected: ActivityKind[],
): T[] {
  if (selected.length === 0) return items;
  return items.filter((item) => selected.includes(item.kind));
}

export function filterStripDay(day: StripDay, selected: ActivityKind[]): StripDay {
  if (selected.length === 0) return day;
  return {
    ...day,
    bars: applyKindFilter(day.bars, selected),
    marks: applyKindFilter(day.marks, selected),
  };
}

export function shiftDay(key: string, delta: number): string {
  const date = parseDayKey(key);
  date.setDate(date.getDate() + delta);
  return dayKey(date);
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
  filter: ActivityKind | "all",
  pinnedDay: string | null,
  locale: Locale = "pt",
): StripDay[] {
  const todayKey = dayKey(now);
  const focusKey =
    pinnedDay && pinnedDay <= todayKey ? pinnedDay : todayKey;
  const focusMs = parseDayKey(focusKey).getTime();
  const keys = new Set<string>();
  keys.add(focusKey);
  for (const entry of entries) {
    keys.add(dayKey(entryStart(entry)));
    if (entry.kind === "sleep" || entry.kind === "breast") {
      const end = entry.endedAt ? new Date(entry.endedAt) : now;
      keys.add(dayKey(end));
    }
  }
  const sortedKeys = [...keys]
    .filter((key) => parseDayKey(key).getTime() <= focusMs)
    .sort((a, b) => parseDayKey(b).getTime() - parseDayKey(a).getTime());
  const selected = filter === "all" ? [] : [filter];
  return sortedKeys
    .map((key) => filterStripDay(buildStripDay(key, entries, now, locale), selected))
    .filter(
      (day) =>
        day.key === focusKey || day.bars.length > 0 || day.marks.length > 0,
    );
}
