import type { SleepKind } from "@/lib/types";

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

export function inferSleepKind(date: Date): SleepKind {
  const hour = date.getHours();
  if (hour >= 19 || hour < 6) return "night";
  return "nap";
}

export function partOfDay(date: Date): string {
  const hour = date.getHours();
  if (hour < 5 || hour >= 21) return "Night";
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${minutes}:${pad(seconds)}`;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

export function formatCompactDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return minutes > 0 ? `${hours}h${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

export function formatDayLabel(day: Date, now: Date): string {
  if (isSameDay(day, now)) return "Today";
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameDay(day, yesterday)) return "Yesterday";
  return day.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

export function formatAge(birthDate: string, now: Date): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const birth = new Date(year, month - 1, day);
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return null;
  }
  const today = startOfDay(now);
  if (birth > today) return "Not born yet";
  const dayCount = Math.round((today.getTime() - birth.getTime()) / 86_400_000);
  if (dayCount === 0) return "Born today";
  if (dayCount === 1) return "1 day old";
  if (dayCount < 14) return `${dayCount} days old`;
  let months =
    (today.getFullYear() - birth.getFullYear()) * 12 +
    (today.getMonth() - birth.getMonth());
  if (today.getDate() < birth.getDate()) months -= 1;
  if (months < 2) {
    const weeks = Math.floor(dayCount / 7);
    return weeks === 1 ? "1 week old" : `${weeks} weeks old`;
  }
  if (months < 24) return months === 1 ? "1 month old" : `${months} months old`;
  const years = Math.floor(months / 12);
  const remainder = months % 12;
  if (remainder === 0) return years === 1 ? "1 year old" : `${years} years old`;
  return `${years} yr ${remainder} mo`;
}

export function displayName(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed : "Your baby";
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

export function toTimeValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function applyTimeOfDay(originalIso: string, time: string): string | null {
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const original = new Date(originalIso);
  if (Number.isNaN(original.getTime())) return null;
  const [hours, minutes] = time.split(":").map(Number);
  const next = new Date(original);
  next.setHours(hours, minutes, 0, 0);
  if (original.getHours() === hours && original.getMinutes() === minutes) {
    return originalIso;
  }
  return next.toISOString();
}

export function applyTimeOfDayRelative(
  baseIso: string,
  time: string,
  boundIso: string,
  role: "start" | "end",
): string | null {
  const applied = applyTimeOfDay(baseIso, time);
  if (!applied) return null;
  const result = new Date(applied);
  const bound = new Date(boundIso);
  if (Number.isNaN(result.getTime()) || Number.isNaN(bound.getTime())) return null;
  if (role === "end" && result.getTime() < bound.getTime()) {
    result.setDate(result.getDate() + 1);
    return result.toISOString();
  }
  if (role === "start" && result.getTime() > bound.getTime()) {
    result.setDate(result.getDate() - 1);
    return result.toISOString();
  }
  return applied;
}

export function applyDatetime(originalIso: string, localValue: string): string | null {
  const next = fromDatetimeLocal(localValue);
  if (!next) return null;
  const original = new Date(originalIso);
  if (Number.isNaN(original.getTime())) return next.toISOString();
  if (
    original.getFullYear() === next.getFullYear() &&
    original.getMonth() === next.getMonth() &&
    original.getDate() === next.getDate() &&
    original.getHours() === next.getHours() &&
    original.getMinutes() === next.getMinutes()
  ) {
    return originalIso;
  }
  return next.toISOString();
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
