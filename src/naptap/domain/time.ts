import { t } from "@/naptap/i18n.ts";
import type { Locale } from "./types.ts";

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toDatetimeLocal(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDatetimeLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function keepStoredInstant(local: string, storedIso: string): string {
  const parsed = fromDatetimeLocal(local);
  if (!parsed) return storedIso;
  if (toDatetimeLocal(new Date(storedIso)) === local) return storedIso;
  return parsed.toISOString();
}

export function isBirthDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

const PT_WEEKDAYS = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];

const PT_MONTHS = [
  "jan.",
  "fev.",
  "mar.",
  "abr.",
  "mai.",
  "jun.",
  "jul.",
  "ago.",
  "set.",
  "out.",
  "nov.",
  "dez.",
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

const EN_MONTHS = [
  "Jan.",
  "Feb.",
  "Mar.",
  "Apr.",
  "May",
  "Jun.",
  "Jul.",
  "Aug.",
  "Sep.",
  "Oct.",
  "Nov.",
  "Dec.",
];

export function formatClock(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatClockAtMinute(minute: number): string {
  const total = Math.round(minute) % 1440;
  return formatClock(new Date(2000, 0, 1, Math.floor(total / 60), total % 60));
}

export function formatDayStamp(day: Date, locale: Locale): string {
  const months = locale === "pt" ? PT_MONTHS : EN_MONTHS;
  return `${day.getDate()} ${months[day.getMonth()]}`;
}

export function formatSummaryDuration(ms: number): string {
  const totalMinutes = Math.floor(Math.max(0, ms) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}min` : `${hours}h`;
  return `${minutes}min`;
}

// A day's total in the 7-day chart, where a column is about 30px wide: "7h01", "8h", "45m".
// The same minutes as formatSummaryDuration, in fewer characters; the column also carries the
// full text for a screen reader.
export function formatColumnDuration(ms: number): string {
  const totalMinutes = Math.floor(Math.max(0, ms) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return minutes > 0 ? `${hours}h${String(minutes).padStart(2, "0")}` : `${hours}h`;
  return `${minutes}m`;
}

// One seconds unit per locale, shared by every duration that still shows seconds.
export function secondsUnit(locale: Locale): string {
  return locale === "pt" ? "s" : "sec";
}

// A running timer on the screens: whole minutes only ("12min", "1h 12min"), and "<1min"
// before the first minute is up. It changes once a minute, so a sleeping parent is not
// watching, or hearing, seconds go by. Stored times keep their seconds; only the label rounds.
export function formatLiveDuration(ms: number): string {
  const totalMinutes = Math.floor(Math.max(0, ms) / 60_000);
  if (totalMinutes < 1) return "<1min";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}min` : `${hours}h`;
  return `${minutes}min`;
}

export function formatDuration(ms: number, locale: Locale): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const unit = secondsUnit(locale);
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}min` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}min ${seconds} ${unit}` : `${minutes}min`;
  }
  return `${seconds} ${unit}`;
}

// A length with its seconds kept at every size, for a value the parent sets to the second:
// "1h 0min 20 s", where formatDuration would show "1h".
export function formatExactDuration(ms: number, locale: Locale): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  if (hours === 0) return formatDuration(ms, locale);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  let label = `${hours}h`;
  if (minutes > 0 || seconds > 0) label += ` ${minutes}min`;
  if (seconds > 0) label += ` ${seconds} ${secondsUnit(locale)}`;
  return label;
}

export function toDurationInput(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function fromDurationInput(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? 0);
  if (minutes > 59 || seconds > 59) return null;
  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

/**
 * "há 3h 21min" for a moment that has passed. One ahead of the clock (a phone whose clock moved
 * back, a trip across time zones) reads "daqui a 3h 21min", never "há <1min": the screen must not
 * call a time later than now "just now". Under a minute either way reads "há <1min".
 */
export function formatAgo(ms: number, locale: Locale): string {
  const totalSeconds = Math.floor(Math.abs(ms) / 1000);
  if (totalSeconds < 60) {
    return locale === "pt" ? "há <1min" : "<1min ago";
  }
  const span = agoSpan(Math.floor(totalSeconds / 60));
  if (ms < 0) return locale === "pt" ? `daqui a ${span}` : `in ${span}`;
  return locale === "pt" ? `há ${span}` : `${span} ago`;
}

/**
 * `formatAgo` for a column about 60px wide, under an activity on Hoje: the hours and minutes are
 * joined as Plano de hoje writes a length ("há 3h21"). Only for a moment that has passed.
 */
export function formatShortAgo(ms: number, locale: Locale): string {
  const totalMinutes = Math.floor(Math.max(0, ms) / 60_000);
  const span = totalMinutes < 1 ? "<1min" : agoSpan(totalMinutes, true);
  return locale === "pt" ? `há ${span}` : `${span} ago`;
}

/** "21min", "3h 21min" (joined: "3h21"), "3h", "2d 4h", "2d" from whole minutes. */
function agoSpan(totalMinutes: number, joined = false): string {
  if (totalMinutes < 60) return `${totalMinutes}min`;
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) {
    const minutes = totalMinutes % 60;
    if (minutes === 0) return `${totalHours}h`;
    return joined ? `${totalHours}h${String(minutes).padStart(2, "0")}` : `${totalHours}h ${minutes}min`;
  }
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

export function weekOfLife(birthDate: string, today: Date): number {
  const birth = parseBirthDate(birthDate);
  if (!birth) return 1;
  const dayCount = wholeDaysBetween(birth, startOfDay(today));
  return Math.floor(dayCount / 7) + 1;
}

export function ageParts(
  birthDate: string,
  today: Date,
): { months: number; days: number } | null {
  const birth = parseBirthDate(birthDate);
  if (!birth) return null;
  const end = startOfDay(today);
  if (birth > end) return null;
  // A birth day the month does not have (the 31st in April) falls on the month's last day.
  const dayIn = (year: number, month: number) =>
    Math.min(birth.getDate(), new Date(year, month + 1, 0).getDate());
  let months =
    (end.getFullYear() - birth.getFullYear()) * 12 +
    (end.getMonth() - birth.getMonth());
  if (end.getDate() < dayIn(end.getFullYear(), end.getMonth())) months -= 1;
  const anchorMonth = birth.getMonth() + months;
  const anchorYear = birth.getFullYear() + Math.floor(anchorMonth / 12);
  const anchorIndex = ((anchorMonth % 12) + 12) % 12;
  const monthAnchor = new Date(anchorYear, anchorIndex, dayIn(anchorYear, anchorIndex));
  const days = Math.round((end.getTime() - monthAnchor.getTime()) / 86_400_000);
  return { months, days };
}

export function dateLine(day: Date, now: Date, locale: Locale): string {
  const weekday = day.getDay();
  const date = day.getDate();
  const month = day.getMonth();
  if (isSameDay(day, now)) {
    if (locale === "pt") {
      return `${t(locale, "date.today")}, ${PT_WEEKDAYS[weekday]}, ${date} ${PT_MONTHS[month]}`;
    }
    return `${t(locale, "date.today")}, ${EN_WEEKDAYS[weekday]}, ${date} ${EN_MONTHS[month]}`;
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameDay(day, yesterday)) {
    if (locale === "pt") {
      return `${t(locale, "date.yesterday")}, ${PT_WEEKDAYS[weekday]}, ${date} ${PT_MONTHS[month]}`;
    }
    return `${t(locale, "date.yesterday")}, ${EN_WEEKDAYS[weekday]}, ${date} ${EN_MONTHS[month]}`;
  }
  if (locale === "pt") {
    const label = PT_WEEKDAYS[weekday];
    return `${label.charAt(0).toUpperCase()}${label.slice(1)}, ${date} ${PT_MONTHS[month]}`;
  }
  return `${EN_WEEKDAYS[weekday]}, ${date} ${EN_MONTHS[month]}`;
}

function parseBirthDate(birthDate: string): Date | null {
  if (!isBirthDate(birthDate)) return null;
  const [year, month, day] = birthDate.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function wholeDaysBetween(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}
