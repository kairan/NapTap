import { dayKey, isSameDay, startOfDay } from "../lib/time.ts";
import { sideLetter, t } from "./i18n.ts";
import { activeSide, sideTotals } from "./log.ts";
import {
  ageParts,
  dateLine as formatDateLine,
  formatAgo,
  formatClock,
  formatDuration,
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
};

export type StripBar = {
  kind: "sleep";
  startMinute: number;
  endMinute: number;
};

export type StripMark = {
  kind: ActivityKind;
  minute: number;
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

function weekdayLabel(day: Date, locale: Locale): string {
  const labels = locale === "pt" ? PT_WEEKDAYS : EN_WEEKDAYS;
  return labels[day.getDay()];
}

function parseDayKey(key: string): Date {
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

function sleepBarsForDay(
  entry: Extract<DaybookEntry, { kind: "sleep" }>,
  day: Date,
  now: Date,
): StripBar[] {
  const dayStart = startOfDay(day);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const startMs = Math.max(Date.parse(entry.startedAt), dayStart.getTime());
  const endMs = Math.min(entryEndMs(entry, now), dayEnd.getTime());
  if (endMs <= startMs) return [];
  return [
    {
      kind: "sleep",
      startMinute: (startMs - dayStart.getTime()) / 60_000,
      endMinute: (endMs - dayStart.getTime()) / 60_000,
    },
  ];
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
  for (const entry of entries) {
    if (entry.kind === "sleep") {
      bars.push(...sleepBarsForDay(entry, day, now));
      continue;
    }
    const start = entryStart(entry);
    if (!isSameDay(start, day)) continue;
    const minute = (start.getTime() - dayStart.getTime()) / 60_000;
    marks.push({ kind: entry.kind, minute });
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
      const side = activeSide(open);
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

export function dateLine(now: Date, locale: Locale): string {
  return formatDateLine(now, locale);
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
  now: Date,
  locale: Locale,
): HomeRow[] {
  const openRows = entries
    .filter(isOpen)
    .sort((a, b) => entryStart(b).getTime() - entryStart(a).getTime())
    .map((entry) => toHomeRow(entry, now, locale));
  const completedRows = entries
    .filter((entry) => !isOpen(entry))
    .sort((a, b) => entryStart(b).getTime() - entryStart(a).getTime())
    .map((entry) => toHomeRow(entry, now, locale));
  return [...openRows, ...completedRows];
}

function toHomeRow(entry: DaybookEntry, now: Date, locale: Locale): HomeRow {
  const start = entryStart(entry);
  if (entry.kind === "sleep") {
    const end = entry.endedAt ? new Date(entry.endedAt) : now;
    return {
      id: entry.id,
      kind: entry.kind,
      open: entry.endedAt === null,
      timeLabel: entry.endedAt
        ? `${formatClock(start)} - ${formatClock(end)}`
        : formatClock(start),
      valueLabel: entry.endedAt
        ? formatDuration(end.getTime() - start.getTime(), locale)
        : formatDuration(now.getTime() - start.getTime(), locale),
      nameLabel: "",
      sun: sleepSun(start),
    };
  }
  if (entry.kind === "breast") {
    return {
      id: entry.id,
      kind: entry.kind,
      open: entry.endedAt === null,
      timeLabel: formatClock(start),
      valueLabel: entry.endedAt
        ? breastSideLabel(entry, locale)
        : t(locale, "timer.inProgress"),
      nameLabel: "",
      sun: false,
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
  };
}

export function timelineDays(
  entries: DaybookEntry[],
  now: Date,
  filter: ActivityKind | "all",
  pinnedDay: string | null,
  locale: Locale = "pt",
): StripDay[] {
  const keys = new Set<string>();
  keys.add(dayKey(now));
  if (pinnedDay) keys.add(pinnedDay);
  for (const entry of entries) {
    keys.add(dayKey(entryStart(entry)));
    if (entry.kind === "sleep" || entry.kind === "breast") {
      const end = entry.endedAt ? new Date(entry.endedAt) : now;
      keys.add(dayKey(end));
    }
  }
  const sortedKeys = [...keys].sort((a, b) => parseDayKey(b).getTime() - parseDayKey(a).getTime());
  const todayKey = dayKey(now);
  return sortedKeys
    .map((key) => {
      let day = buildStripDay(key, entries, now, locale);
      if (filter !== "all") {
        day = {
          ...day,
          bars: day.bars.filter((bar) => bar.kind === filter),
          marks: day.marks.filter((mark) => mark.kind === filter),
        };
      }
      return day;
    })
    .filter(
      (day) =>
        day.key === todayKey ||
        day.key === pinnedDay ||
        day.bars.length > 0 ||
        day.marks.length > 0,
    );
}
