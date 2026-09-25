import type {
  AmountUnit,
  BottleEntry,
  BreastEntry,
  BreastSide,
  EditForm,
  Entry,
  SleepEntry,
  SleepKind,
} from "@/lib/types";
import {
  applyDatetime,
  dayKey,
  formatClock,
  formatDayLabel,
  formatDuration,
  formatTime,
  fromDatetimeLocal,
  isSameDay,
  startOfDay,
  toDatetimeLocal,
} from "@/lib/time";

export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function cleanNote(note: string): string {
  return note.trim().slice(0, 500);
}

export function parseAmount(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0 || value > 10_000) return null;
  return Math.round(value * 100) / 100;
}

export function activeSleep(entries: Entry[]): SleepEntry | null {
  const open = entries.filter(
    (entry): entry is SleepEntry => entry.kind === "sleep" && entry.endedAt === null,
  );
  open.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  return open[0] ?? null;
}

export function activeBreast(entries: Entry[]): BreastEntry | null {
  const open = entries.filter(
    (entry): entry is BreastEntry => entry.kind === "breast" && entry.endedAt === null,
  );
  open.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  return open[0] ?? null;
}

export function activeBottle(entries: Entry[]): BottleEntry | null {
  const open = entries.filter(
    (entry): entry is BottleEntry => entry.kind === "bottle" && entry.endedAt === null,
  );
  open.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  return open[0] ?? null;
}

export function lastBreastSide(entries: Entry[]): BreastSide {
  for (const entry of entries) {
    if (entry.kind === "breast") return entry.side;
  }
  return "left";
}

export function lastBottleMeta(entries: Entry[]): { feedType: string; unit: AmountUnit } {
  for (const entry of entries) {
    if (entry.kind === "bottle") return { feedType: entry.feedType, unit: entry.unit };
  }
  return { feedType: "Breast milk", unit: "ml" };
}

export function sleepMsOnDay(entries: Entry[], day: Date, now: Date): number {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = dayStart + 86_400_000;
  const cap = Math.min(now.getTime(), dayEnd);
  let total = 0;
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    const start = Date.parse(entry.startedAt);
    const rawEnd = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
    if (Number.isNaN(start) || Number.isNaN(rawEnd)) continue;
    const end = Math.min(rawEnd, now.getTime());
    const overlapStart = Math.max(start, dayStart);
    const overlapEnd = Math.min(end, cap);
    if (overlapEnd > overlapStart) total += overlapEnd - overlapStart;
  }
  return total;
}

export function feedCountOnDay(entries: Entry[], day: Date, now: Date): number {
  return entries.filter((entry) => feedFallsOnDay(entry, day, now)).length;
}

export function lastFeedLabel(entries: Entry[], now: Date): string {
  if (
    entries.some(
      (entry) =>
        (entry.kind === "breast" || entry.kind === "bottle") && entry.endedAt === null,
    )
  ) {
    return "Now";
  }
  let latest: number | null = null;
  for (const entry of entries) {
    const stamp = feedStamp(entry);
    if (stamp === null || Number.isNaN(stamp)) continue;
    if (latest === null || stamp > latest) latest = stamp;
  }
  if (latest === null) return "None";
  const elapsed = now.getTime() - latest;
  if (elapsed < 45_000) return "Just now";
  return formatDuration(elapsed);
}

export function awakeCopy(entries: Entry[], now: Date): string {
  const ended = entries
    .filter((entry): entry is SleepEntry => entry.kind === "sleep" && entry.endedAt !== null)
    .sort((a, b) => Date.parse(b.endedAt ?? "") - Date.parse(a.endedAt ?? ""));
  const last = ended[0];
  if (!last?.endedAt) return "No sleep logged yet";
  const endedAt = new Date(last.endedAt);
  const elapsed = now.getTime() - endedAt.getTime();
  if (elapsed < 60_000) return `Woke at ${formatTime(endedAt)}`;
  return `Up for ${formatDuration(elapsed)} · woke ${formatTime(endedAt)}`;
}

export function sinceCopy(startedAt: string, now: Date): string {
  const start = new Date(startedAt);
  if (Number.isNaN(start.getTime())) return "Sleep in progress";
  const time = formatTime(start);
  if (isSameDay(start, now)) return `Since ${time}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameDay(start, yesterday)) return `Since yesterday, ${time}`;
  const weekday = start.toLocaleDateString(undefined, { weekday: "short" });
  return `Since ${weekday} ${time}`;
}

export function entryTitle(entry: Entry): string {
  if (entry.kind === "sleep") return entry.sleepKind === "night" ? "Night sleep" : "Nap";
  if (entry.kind === "breast") return `Breast · ${sideLabel(entry.side)}`;
  return entry.feedType.trim() || (entry.kind === "bottle" ? "Bottle" : "Solid meal");
}

export function entryDetail(entry: Entry, now: Date): string {
  if (entry.kind === "sleep" || entry.kind === "breast" || entry.kind === "bottle") {
    const start = new Date(entry.startedAt);
    const startLabel = formatTime(start);
    if (!entry.endedAt) {
      const elapsed = Math.max(0, now.getTime() - start.getTime());
      return `${startLabel} · ${formatClock(elapsed)} so far`;
    }
    const end = new Date(entry.endedAt);
    const elapsed = Math.max(0, end.getTime() - start.getTime());
    if (entry.kind === "bottle") {
      const amount = entry.amount === null ? null : formatAmount(entry.amount, entry.unit);
      if (elapsed < 30_000) {
        const when = formatTime(end);
        return amount ? `${amount} · ${when}` : when;
      }
      const range = `${startLabel} – ${formatTime(end)} · ${formatDuration(elapsed)}`;
      return amount ? `${amount} · ${range}` : range;
    }
    return `${startLabel} – ${formatTime(end)} · ${formatDuration(elapsed)}`;
  }
  const when = formatTime(new Date(entry.at));
  if (entry.amount === null) return when;
  return `${formatAmount(entry.amount, entry.unit)} · ${when}`;
}

export function formatAmount(amount: number, unit: AmountUnit): string {
  const rounded = Math.round(amount * 100) / 100;
  const text = Number.isInteger(rounded) ? String(rounded) : String(rounded);
  if (unit === "ml") return `${text} ml`;
  if (unit === "oz") return `${text} oz`;
  return text;
}

export type DayGroup = {
  key: string;
  label: string;
  items: Entry[];
};

export function groupEntries(entries: Entry[], now: Date): DayGroup[] {
  const sorted = [...entries].sort((a, b) => anchorMs(b) - anchorMs(a));
  const groups: DayGroup[] = [];
  for (const entry of sorted) {
    const when = new Date(anchorMs(entry));
    const key = dayKey(when);
    const last = groups[groups.length - 1];
    if (!last || last.key !== key) {
      groups.push({ key, label: formatDayLabel(when, now), items: [entry] });
    } else {
      last.items.push(entry);
    }
  }
  return groups;
}

export function entryConflict(entries: Entry[], next: Entry, now = Date.now()): string | null {
  if (next.kind === "sleep" || next.kind === "breast" || next.kind === "bottle") {
    const start = Date.parse(next.startedAt);
    if (Number.isNaN(start)) return "That start time doesn’t look right.";
    if (start > now + 60_000) return "The start time is in the future.";
    if (next.endedAt) {
      const end = Date.parse(next.endedAt);
      if (Number.isNaN(end)) return "That end time doesn’t look right.";
      if (end < start) return "The end is before the start.";
      if (end > now + 60_000) return "The end time is in the future.";
    } else {
      const otherOpen = entries.some(
        (entry) => entry.id !== next.id && entry.kind === next.kind && entry.endedAt === null,
      );
      if (otherOpen) {
        if (next.kind === "sleep") return "Another sleep is still open. End that one first.";
        if (next.kind === "breast") return "Another breastfeed is still timing. End that one first.";
        return "Another bottle is still timing. End that one first.";
      }
    }
  }
  if (next.kind === "bottle" || next.kind === "solid") {
    if (!next.feedType.trim()) return "Add what it was.";
  }
  if (next.kind === "solid") {
    const at = Date.parse(next.at);
    if (Number.isNaN(at)) return "That time doesn’t look right.";
    if (at > now + 60_000) return "That time is in the future.";
  }
  return null;
}

export function formFromEntry(entry: Entry): EditForm {
  const blank: EditForm = {
    sleepKind: "nap",
    side: "left",
    startedLocal: "",
    endedLocal: "",
    feedType: "",
    amount: "",
    unit: "ml",
    whenLocal: "",
    note: entry.note,
  };
  if (entry.kind === "sleep") {
    return {
      ...blank,
      sleepKind: entry.sleepKind,
      startedLocal: toDatetimeLocal(new Date(entry.startedAt)),
      endedLocal: entry.endedAt ? toDatetimeLocal(new Date(entry.endedAt)) : "",
    };
  }
  if (entry.kind === "breast") {
    return {
      ...blank,
      side: entry.side,
      startedLocal: toDatetimeLocal(new Date(entry.startedAt)),
      endedLocal: entry.endedAt ? toDatetimeLocal(new Date(entry.endedAt)) : "",
    };
  }
  if (entry.kind === "bottle") {
    return {
      ...blank,
      feedType: entry.feedType,
      amount: entry.amount === null ? "" : String(entry.amount),
      unit: entry.unit,
      startedLocal: toDatetimeLocal(new Date(entry.startedAt)),
      endedLocal: entry.endedAt ? toDatetimeLocal(new Date(entry.endedAt)) : "",
    };
  }
  return {
    ...blank,
    feedType: entry.feedType,
    amount: entry.amount === null ? "" : String(entry.amount),
    unit: entry.unit,
    whenLocal: toDatetimeLocal(new Date(entry.at)),
  };
}

export function buildEdited(
  entry: Entry,
  form: EditForm,
): { next: Entry } | { error: string } {
  const note = cleanNote(form.note);
  if (entry.kind === "sleep" || entry.kind === "breast" || entry.kind === "bottle") {
    const startedAt = applyDatetime(entry.startedAt, form.startedLocal);
    if (!startedAt) return { error: "Add a start time." };
    let endedAt: string | null = null;
    if (form.endedLocal.trim()) {
      const resolved = entry.endedAt
        ? applyDatetime(entry.endedAt, form.endedLocal)
        : (fromDatetimeLocal(form.endedLocal)?.toISOString() ?? null);
      if (!resolved) return { error: "That end time doesn’t look right." };
      endedAt = resolved;
    }
    if (entry.kind === "sleep") {
      return {
        next: { ...entry, sleepKind: form.sleepKind, startedAt, endedAt, note },
      };
    }
    if (entry.kind === "breast") {
      return { next: { ...entry, side: form.side, startedAt, endedAt, note } };
    }
    const feedType = form.feedType.trim().slice(0, 80);
    if (!feedType) return { error: "Add what was in the bottle." };
    let amount: number | null = null;
    if (form.amount.trim()) {
      amount = parseAmount(form.amount);
      if (amount === null) return { error: "Use a number greater than zero, or leave the amount blank." };
    }
    return { next: { ...entry, feedType, amount, unit: form.unit, startedAt, endedAt, note } };
  }
  const feedType = form.feedType.trim().slice(0, 80);
  if (!feedType) return { error: "Add what baby ate." };
  const when = applyDatetime(entry.at, form.whenLocal);
  if (!when) return { error: "Add the time this feed happened." };
  let amount: number | null = null;
  if (form.amount.trim()) {
    amount = parseAmount(form.amount);
    if (amount === null) {
      return { error: "Use a number greater than zero, or leave the amount blank." };
    }
  }
  return { next: { ...entry, feedType, amount, unit: form.unit, at: when, note } };
}

export function asSleepKind(value: string): SleepKind {
  return value === "night" ? "night" : "nap";
}

export function asSide(value: string): BreastSide {
  if (value === "right" || value === "both") return value;
  return "left";
}

export function asUnit(value: string): AmountUnit {
  if (value === "oz" || value === "other") return value;
  return "ml";
}

function feedFallsOnDay(entry: Entry, day: Date, now: Date): boolean {
  if (entry.kind === "sleep") return false;
  if ((entry.kind === "breast" || entry.kind === "bottle") && entry.endedAt === null) {
    return isSameDay(day, now);
  }
  const stamp = feedStamp(entry);
  if (stamp === null || Number.isNaN(stamp)) return false;
  return isSameDay(new Date(stamp), day);
}

function feedStamp(entry: Entry): number | null {
  if (entry.kind === "sleep") return null;
  if (entry.kind === "breast" || entry.kind === "bottle") {
    if (!entry.endedAt) return null;
    return Date.parse(entry.endedAt);
  }
  return Date.parse(entry.at);
}

function anchorMs(entry: Entry): number {
  if (entry.kind === "sleep" || entry.kind === "breast" || entry.kind === "bottle") {
    return Date.parse(entry.startedAt);
  }
  return Date.parse(entry.at);
}

function sideLabel(side: BreastSide): string {
  if (side === "left") return "Left";
  if (side === "right") return "Right";
  return "Both sides";
}
