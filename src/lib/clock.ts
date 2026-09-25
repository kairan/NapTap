import { formatClock, formatCompactDuration, formatTime, isSameDay, startOfDay } from "./time";
import type { BottleEntry, BreastEntry, Entry, SleepEntry, SleepKind } from "./types";

export type ClockArc = {
  id: string;
  entryId: string;
  sleepKind: SleepKind;
  startFraction: number;
  lengthFraction: number;
  open: boolean;
};

export type ClockMarkerKind =
  | "wake"
  | "nap"
  | "bed"
  | "bottle"
  | "breast"
  | "solid"
  | "now"
  | "next-nap"
  | "bed-plan";

export type ClockMarker = {
  id: string;
  kind: ClockMarkerKind;
  date: Date;
  fraction: number;
  predicted?: boolean;
  label: string;
  entryId?: string;
};

export type CenterStatus = {
  eyebrow: string;
  title: string;
  subtitle: string;
};

export function hoursFromMidnight(date: Date): number {
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
}

export function fractionFromNoon(date: Date): number {
  return ((hoursFromMidnight(date) - 12 + 24) % 24) / 24;
}

export function polarPoint(
  fraction: number,
  radius: number,
  cx = 100,
  cy = 100,
): { x: number; y: number } {
  const rad = ((-90 + fraction * 360) * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}

export function ageMonths(birthDate: string | null, now: Date): number | null {
  if (!birthDate) return null;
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
  if (birth > today) return null;
  let months =
    (today.getFullYear() - birth.getFullYear()) * 12 + (today.getMonth() - birth.getMonth());
  if (today.getDate() < birth.getDate()) months -= 1;
  return Math.max(0, months);
}

export function wakeWindowMs(birthDate: string | null, now: Date): number {
  const months = ageMonths(birthDate, now);
  if (months === null) return 2 * 60 * 60 * 1000;
  if (months < 1) return 45 * 60 * 1000;
  if (months < 2) return 60 * 60 * 1000;
  if (months < 3) return 75 * 60 * 1000;
  if (months < 4) return 90 * 60 * 1000;
  if (months < 6) return 2 * 60 * 60 * 1000;
  if (months < 8) return 150 * 60 * 1000;
  if (months < 12) return 3 * 60 * 60 * 1000;
  if (months < 18) return 4 * 60 * 60 * 1000;
  return 5 * 60 * 60 * 1000;
}

export function lastWakeAt(entries: Entry[]): Date | null {
  const ended = entries
    .filter((entry): entry is SleepEntry => entry.kind === "sleep" && entry.endedAt !== null)
    .sort((a, b) => Date.parse(b.endedAt ?? "") - Date.parse(a.endedAt ?? ""));
  const last = ended[0];
  if (!last?.endedAt) return null;
  const date = new Date(last.endedAt);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function endedNapsOnDay(entries: Entry[], day: Date): number {
  return entries.filter((entry) => {
    if (entry.kind !== "sleep" || entry.sleepKind !== "nap" || !entry.endedAt) return false;
    return isSameDay(new Date(entry.startedAt), day);
  }).length;
}

export function nextNapAt(
  entries: Entry[],
  now: Date,
  birthDate: string | null,
): Date | null {
  if (openSleep(entries)) return null;
  const wake = lastWakeAt(entries);
  if (!wake) return null;
  return new Date(wake.getTime() + wakeWindowMs(birthDate, now));
}

export function typicalBedtime(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 19, 30, 0, 0);
}

export function sleepArcsOnDay(entries: Entry[], day: Date, now: Date): ClockArc[] {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = dayStart + 86_400_000;
  const arcs: ClockArc[] = [];
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    const start = Date.parse(entry.startedAt);
    const rawEnd = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
    if (Number.isNaN(start) || Number.isNaN(rawEnd)) continue;
    const end = Math.max(start, rawEnd);
    const clippedStart = Math.max(start, dayStart);
    const clippedEnd = Math.min(end, dayEnd);
    if (clippedEnd <= clippedStart) continue;
    const pieces = fractionsForRange(clippedStart, clippedEnd);
    for (const piece of pieces) {
      arcs.push({
        id: `${entry.id}-${piece.startFraction.toFixed(4)}`,
        entryId: entry.id,
        sleepKind: entry.sleepKind,
        startFraction: piece.startFraction,
        lengthFraction: piece.lengthFraction,
        open: entry.endedAt === null,
      });
    }
  }
  return arcs;
}

export function clockMarkers(
  entries: Entry[],
  day: Date,
  now: Date,
  birthDate: string | null,
): ClockMarker[] {
  const markers: ClockMarker[] = [
    {
      id: "now",
      kind: "now",
      date: now,
      fraction: fractionFromNoon(now),
      label: formatTime(now),
    },
  ];

  for (const entry of entries) {
    if (entry.kind === "sleep") {
      const start = new Date(entry.startedAt);
      if (!Number.isNaN(start.getTime()) && isSameDay(start, day)) {
        markers.push({
          id: `${entry.id}-start`,
          kind: entry.sleepKind === "night" ? "bed" : "nap",
          date: start,
          fraction: fractionFromNoon(start),
          label: formatTime(start),
          entryId: entry.id,
        });
      }
      if (entry.endedAt) {
        const end = new Date(entry.endedAt);
        if (!Number.isNaN(end.getTime()) && isSameDay(end, day)) {
          markers.push({
            id: `${entry.id}-end`,
            kind: entry.sleepKind === "night" ? "wake" : "nap",
            date: end,
            fraction: fractionFromNoon(end),
            label: formatTime(end),
            entryId: entry.id,
          });
        }
      }
      continue;
    }
    const when =
      entry.kind === "solid"
        ? new Date(entry.at)
        : new Date(entry.endedAt ?? entry.startedAt);
    if (Number.isNaN(when.getTime()) || !isSameDay(when, day)) continue;
    markers.push({
      id: entry.id,
      kind: entry.kind,
      date: when,
      fraction: fractionFromNoon(when),
      label: formatTime(when),
      entryId: entry.id,
    });
  }

  const nextNap = nextNapAt(entries, now, birthDate);
  if (nextNap && nextNap.getTime() > now.getTime() && isSameDay(nextNap, day)) {
    if (!nearExisting(markers, nextNap)) {
      markers.push({
        id: "next-nap",
        kind: "next-nap",
        date: nextNap,
        fraction: fractionFromNoon(nextNap),
        predicted: true,
        label: formatTime(nextNap),
      });
    }
  }

  const bedtime = typicalBedtime(now);
  const hasNight = entries.some(
    (entry) =>
      entry.kind === "sleep" &&
      entry.sleepKind === "night" &&
      isSameDay(new Date(entry.startedAt), day),
  );
  if (!hasNight && bedtime.getTime() > now.getTime()) {
    if (!nearExisting(markers, bedtime)) {
      markers.push({
        id: "bed-plan",
        kind: "bed-plan",
        date: bedtime,
        fraction: fractionFromNoon(bedtime),
        predicted: true,
        label: formatTime(bedtime),
      });
    }
  }

  return markers;
}

export function centerStatus(
  entries: Entry[],
  now: Date,
  birthDate: string | null,
): CenterStatus {
  const asleep = openSleep(entries);
  if (asleep) {
    const start = new Date(asleep.startedAt);
    const elapsed = Math.max(0, now.getTime() - start.getTime());
    return {
      eyebrow: asleep.sleepKind === "night" ? "Night sleep" : "Nap in progress",
      title: formatClock(elapsed),
      subtitle: Number.isNaN(start.getTime())
        ? "Tap End when baby wakes"
        : `Since ${formatTime(start)} · tap End when up`,
    };
  }

  const breast = openBreast(entries);
  if (breast) {
    const start = new Date(breast.startedAt);
    const elapsed = Math.max(0, now.getTime() - start.getTime());
    return {
      eyebrow: "Breastfeed",
      title: formatClock(elapsed),
      subtitle: `${sideLabel(breast.side)} · tap End when done`,
    };
  }

  const bottle = openBottle(entries);
  if (bottle) {
    const start = new Date(bottle.startedAt);
    const elapsed = Math.max(0, now.getTime() - start.getTime());
    return {
      eyebrow: "Bottle",
      title: formatClock(elapsed),
      subtitle: "Tap End when done",
    };
  }

  const wake = lastWakeAt(entries);
  const next = nextNapAt(entries, now, birthDate);
  const ordinal = napOrdinal(endedNapsOnDay(entries, now));
  if (wake && next) {
    const remaining = next.getTime() - now.getTime();
    if (remaining > 45_000) {
      return {
        eyebrow: `${ordinal} nap in`,
        title: formatCompactDuration(remaining),
        subtitle: `Around ${formatTime(next)}`,
      };
    }
    return {
      eyebrow: "Nap window",
      title: formatCompactDuration(now.getTime() - wake.getTime()),
      subtitle: "Time for a nap",
    };
  }

  if (wake) {
    return {
      eyebrow: "Awake",
      title: formatCompactDuration(now.getTime() - wake.getTime()),
      subtitle: `Up since ${formatTime(wake)}`,
    };
  }

  return {
    eyebrow: entries.length === 0 ? "Nothing logged yet" : "Ready",
    title: "Tap +",
    subtitle: "Sleep and feeds land on the clock",
  };
}

function openSleep(entries: Entry[]): SleepEntry | null {
  return latestOpen(entries, "sleep");
}

function openBreast(entries: Entry[]): BreastEntry | null {
  return latestOpen(entries, "breast");
}

function openBottle(entries: Entry[]): BottleEntry | null {
  return latestOpen(entries, "bottle");
}

function latestOpen<K extends "sleep" | "breast" | "bottle">(
  entries: Entry[],
  kind: K,
): Extract<Entry, { kind: K; endedAt: string | null }> | null {
  const open = entries.filter(
    (entry): entry is Extract<Entry, { kind: K; endedAt: string | null }> =>
      entry.kind === kind && entry.endedAt === null,
  );
  open.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  return open[0] ?? null;
}

function sideLabel(side: BreastEntry["side"]): string {
  if (side === "left") return "Left";
  if (side === "right") return "Right";
  return "Both sides";
}

export function agoLabel(date: Date, now: Date): string {
  const elapsed = now.getTime() - date.getTime();
  if (elapsed < 45_000) return "Just now";
  return `${formatCompactDuration(elapsed)} ago`;
}

export function napOrdinal(index: number): string {
  const words = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"];
  return words[index] ?? `${index + 1}th`;
}

function fractionsForRange(startMs: number, endMs: number): {
  startFraction: number;
  lengthFraction: number;
}[] {
  const lengthFraction = (endMs - startMs) / 86_400_000;
  if (lengthFraction <= 0) return [];
  if (lengthFraction >= 1 - 1 / 86_400) {
    return [{ startFraction: 0, lengthFraction: 1 }];
  }
  const startFraction = fractionFromNoon(new Date(startMs));
  const endFraction = fractionFromNoon(new Date(endMs));
  if (startFraction <= endFraction) {
    return [{ startFraction, lengthFraction: endFraction - startFraction }];
  }
  return [
    { startFraction, lengthFraction: 1 - startFraction },
    { startFraction: 0, lengthFraction: endFraction },
  ];
}

function nearExisting(markers: ClockMarker[], date: Date): boolean {
  return markers.some((marker) => Math.abs(marker.date.getTime() - date.getTime()) < 15 * 60 * 1000);
}
