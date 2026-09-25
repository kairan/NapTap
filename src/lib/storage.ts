import type {
  AmountUnit,
  Baby,
  BreastEntry,
  BreastSide,
  BottleEntry,
  Entry,
  SleepEntry,
  SleepKind,
  SolidEntry,
  Store,
} from "@/lib/types";
import { isBirthDate } from "@/lib/time";

export const STORAGE_KEY = "naptap.v1";

export function emptyStore(): Store {
  return { baby: { name: "", birthDate: null }, entries: [] };
}

export type LoadResult = {
  store: Store;
  recovered: boolean;
};

export function loadStore(): LoadResult {
  if (typeof localStorage === "undefined") {
    return { store: emptyStore(), recovered: false };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { store: emptyStore(), recovered: false };
    const parsed: unknown = JSON.parse(raw);
    const store = parseStore(parsed);
    if (!store) return { store: emptyStore(), recovered: true };
    return { store, recovered: false };
  } catch {
    return { store: emptyStore(), recovered: true };
  }
}

export function saveStore(store: Store): void {
  if (typeof localStorage === "undefined") return;
  try {
    const payload = {
      version: 1 as const,
      baby: store.baby,
      entries: store.entries,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Keep the in-memory log if the browser refuses the write.
  }
}

export function parseStore(value: unknown): Store | null {
  if (!isRecord(value)) return null;
  if (value.version !== undefined && value.version !== 1) return null;
  if (value.entries !== undefined && !Array.isArray(value.entries)) return null;
  const baby = parseBaby(value.baby);
  const seen = new Set<string>();
  const entries: Entry[] = [];
  if (Array.isArray(value.entries)) {
    for (const item of value.entries) {
      const entry = parseEntry(item);
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      entries.push(entry);
    }
  }
  return { baby, entries };
}

function parseBaby(value: unknown): Baby {
  if (!isRecord(value)) return { name: "", birthDate: null };
  const name = typeof value.name === "string" ? value.name.trim().slice(0, 40) : "";
  const birthDate =
    typeof value.birthDate === "string" && isBirthDate(value.birthDate)
      ? value.birthDate
      : null;
  return { name, birthDate };
}

function parseEntry(value: unknown): Entry | null {
  if (!isRecord(value) || typeof value.kind !== "string") return null;
  if (value.kind === "sleep") return parseSleep(value);
  if (value.kind === "breast") return parseBreast(value);
  if (value.kind === "bottle") return parseBottle(value);
  if (value.kind === "solid") return parseSolid(value);
  return null;
}

function parseSleep(value: Record<string, unknown>): SleepEntry | null {
  if (!isId(value.id) || !isIso(value.startedAt)) return null;
  if (value.endedAt !== null && value.endedAt !== undefined && !isIso(value.endedAt)) {
    return null;
  }
  if (!isSleepKind(value.sleepKind)) return null;
  const endedAt = isIso(value.endedAt) ? value.endedAt : null;
  if (endedAt && Date.parse(endedAt) < Date.parse(value.startedAt)) return null;
  return {
    id: value.id,
    kind: "sleep",
    startedAt: value.startedAt,
    endedAt,
    sleepKind: value.sleepKind,
    note: noteOf(value.note),
  };
}

function parseBreast(value: Record<string, unknown>): BreastEntry | null {
  if (!isId(value.id) || !isIso(value.startedAt) || !isSide(value.side)) return null;
  if (value.endedAt !== null && value.endedAt !== undefined && !isIso(value.endedAt)) {
    return null;
  }
  const endedAt = isIso(value.endedAt) ? value.endedAt : null;
  if (endedAt && Date.parse(endedAt) < Date.parse(value.startedAt)) return null;
  return {
    id: value.id,
    kind: "breast",
    side: value.side,
    startedAt: value.startedAt,
    endedAt,
    note: noteOf(value.note),
  };
}

function parseBottle(value: Record<string, unknown>): BottleEntry | null {
  if (!isId(value.id) || !isUnit(value.unit)) return null;
  if (typeof value.feedType !== "string" || !value.feedType.trim()) return null;
  const startedAt = isIso(value.startedAt)
    ? value.startedAt
    : isIso(value.at)
      ? value.at
      : null;
  if (!startedAt) return null;
  let endedAt: string | null;
  if (isIso(value.startedAt)) {
    if (value.endedAt === null || value.endedAt === undefined) endedAt = null;
    else if (isIso(value.endedAt)) endedAt = value.endedAt;
    else return null;
  } else {
    endedAt = startedAt;
  }
  if (endedAt && Date.parse(endedAt) < Date.parse(startedAt)) return null;
  let amount: number | null = null;
  if (value.amount !== null && value.amount !== undefined) {
    if (!isPositiveAmount(value.amount)) return null;
    amount = roundAmount(value.amount);
  }
  return {
    id: value.id,
    kind: "bottle",
    feedType: value.feedType.trim().slice(0, 80),
    amount,
    unit: value.unit,
    startedAt,
    endedAt,
    note: noteOf(value.note),
  };
}

function parseSolid(value: Record<string, unknown>): SolidEntry | null {
  if (!isId(value.id) || !isIso(value.at) || !isUnit(value.unit)) return null;
  if (typeof value.feedType !== "string" || !value.feedType.trim()) return null;
  let amount: number | null = null;
  if (value.amount !== null && value.amount !== undefined) {
    if (!isPositiveAmount(value.amount)) return null;
    amount = roundAmount(value.amount);
  }
  return {
    id: value.id,
    kind: "solid",
    feedType: value.feedType.trim().slice(0, 80),
    amount,
    unit: value.unit,
    at: value.at,
    note: noteOf(value.note),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 80;
}

function isIso(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isSleepKind(value: unknown): value is SleepKind {
  return value === "nap" || value === "night";
}

function isSide(value: unknown): value is BreastSide {
  return value === "left" || value === "right" || value === "both";
}

function isUnit(value: unknown): value is AmountUnit {
  return value === "ml" || value === "oz" || value === "other";
}

function isPositiveAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 10_000;
}

function roundAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

function noteOf(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 500) : "";
}
