import { dayKey, isSameDay, startOfDay } from "../lib/time.ts";
import { sideLetter, t } from "./i18n.ts";
import { activeSide, sideTotals, sleepActiveMs } from "./log.ts";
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
  EventType,
  Locale,
} from "./types.ts";

export type HomeRow = {
  id: string;
  kind: ActivityKind | "custom";
  typeId?: string;
  open: boolean;
  timeLabel: string;
  valueLabel: string;
  nameLabel: string;
  sun: boolean;
  night: boolean;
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

export type StripMark = {
  kind: ActivityKind | "custom";
  typeId?: string;
  icon?: EventType["icon"];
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

function customTimerMark(
  entry: Extract<DaybookEntry, { kind: "custom"; mode: "timer" }>,
  day: Date,
  now: Date,
  eventTypes: EventType[],
): StripMark | null {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = dayStart + 86_400_000;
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
  return {
    kind: "custom",
    typeId: entry.typeId,
    icon: eventTypes.find((type) => type.id === entry.typeId)?.icon ?? "star",
    minute: (startMs - dayStart) / 60_000,
    endMinute: (endMs - dayStart) / 60_000,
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
  eventTypes: EventType[],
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
    if (entry.kind === "custom" && entry.mode === "timer") {
      const mark = customTimerMark(entry, day, now, eventTypes);
      if (mark) marks.push(mark);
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
    if (entry.kind === "custom") {
      marks.push({
        kind: "custom",
        typeId: entry.typeId,
        icon: eventTypes.find((type) => type.id === entry.typeId)?.icon ?? "star",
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
      return formatDuration(sleepActiveMs(open, now), locale);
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
    if (!isSameDay(start, now) || entry.kind === "custom") continue;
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

export function daySummary(
  entries: DaybookEntry[],
  day: Date,
  now: Date,
  locale: Locale,
  eventTypes: EventType[] = [],
): SummaryLine[] {
  const visible = entries.filter((entry) => onDay(entry, day, now));
  const builtIn = KIND_ORDER.flatMap((kind): SummaryLine[] => {
    const ofKind = visible.filter((entry) => entry.kind === kind);
    if (ofKind.length === 0) return [];
    if (kind === "sleep") {
      const total = ofKind.reduce((sum, entry) => {
        if (entry.kind !== "sleep") return sum;
        return sum + sleepActiveMs(entry, now);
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
  const custom = eventTypes.flatMap((type): SummaryLine[] => {
    const ofType = visible.filter(
      (entry) => entry.kind === "custom" && entry.typeId === type.id,
    );
    if (ofType.length === 0) return [];
    if (!type.timed) {
      return [
        {
          kind: "custom",
          typeId: type.id,
          count: ofType.length,
          totalLabel: "",
          detailLabel: "",
        },
      ];
    }
    const total = ofType.reduce((sum, entry) => {
      if (entry.kind !== "custom" || entry.mode !== "timer") return sum;
      const end = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
      return sum + Math.max(0, end - Date.parse(entry.startedAt));
    }, 0);
    return [
      {
        kind: "custom",
        typeId: type.id,
        count: ofType.length,
        totalLabel: formatSummaryDuration(total),
        detailLabel: "",
      },
    ];
  });
  return [...builtIn, ...custom];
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
  if (entry.kind === "health") {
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
        ? formatDuration(end!.getTime() - start.getTime(), locale)
        : t(locale, "timer.inProgress"),
      nameLabel,
      sun: false,
      night: false,
    };
  }
  return {
    id: entry.id,
    kind: "custom",
    typeId: entry.typeId,
    open: false,
    timeLabel: formatClock(start),
    valueLabel: entry.note,
    nameLabel,
    sun: false,
    night: false,
  };
}

export function stripDay(
  entries: DaybookEntry[],
  day: Date,
  now: Date,
  locale: Locale,
  eventTypes: EventType[] = [],
): StripDay {
  return buildStripDay(dayKey(day), entries, now, locale, eventTypes);
}

export function kindFilterKey(item: { kind: string; typeId?: string }): string {
  if (item.kind === "custom" && item.typeId) return `custom:${item.typeId}`;
  return item.kind;
}

export function toggleKindFilter(selected: readonly string[], kind: string): string[] {
  if (selected.length === 0) return [kind];
  if (selected.includes(kind)) return selected.filter((item) => item !== kind);
  return [...selected, kind];
}

export function kindFilterActive(selected: readonly string[], kind: string): boolean {
  return selected.length === 0 || selected.includes(kind);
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
