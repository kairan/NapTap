import { isStorableAmount } from "@/naptap/domain/amount.ts";
import { entryProblem } from "@/naptap/domain/entry-rules.ts";
import { isBirthDate } from "@/naptap/domain/time.ts";
import type {
  BabyProfile,
  BreastEntry,
  CustomEntry,
  LogEntry,
  LogState,
  DiaperCondition,
  DiaperEntry,
  DoseUnit,
  EventType,
  Measure,
  HealthEntry,
  Locale,
  MedicineEntry,
  Side,
  SideRun,
  SkyTheme,
  SleepEntry,
} from "@/naptap/domain/types.ts";
import { parseReminders } from "@/naptap/domain/reminders.ts";
import { parseRoutine } from "@/naptap/domain/routine.ts";
import { DIAPER_CONDITIONS, DOSE_UNITS, SIDES, isAmountUnit, isEventColor, isEventIcon, isOneOf, SKY_THEMES } from "@/naptap/domain/types.ts";

export const LOG_KEY = "naptap.log.v1";

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function emptyState(): LogState {
  return {
    locale: "pt",
    skyTheme: "auto",
    baby: { name: "", birthDate: null },
    routine: [],
    reminders: [],
    eventTypes: [],
    entries: [],
  };
}

export function loadLog(
  storage: StorageLike = defaultStorage(),
): { state: LogState; recovered: boolean } {
  try {
    const raw = storage.getItem(LOG_KEY);
    if (raw === null) return { state: emptyState(), recovered: false };
    const parsed: unknown = JSON.parse(raw);
    const state = parseLog(parsed);
    if (!state) return { state: emptyState(), recovered: true };
    return { state, recovered: false };
  } catch {
    return { state: emptyState(), recovered: true };
  }
}

export function saveLog(
  state: LogState,
  storage: StorageLike = defaultStorage(),
): boolean {
  try {
    storage.setItem(
      LOG_KEY,
      JSON.stringify({
        version: 1 as const,
        locale: state.locale,
        skyTheme: state.skyTheme,
        baby: state.baby,
        routine: state.routine,
        reminders: state.reminders,
        eventTypes: state.eventTypes,
        entries: state.entries,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether two logs store the same. Both go through parseLog first: a log built in memory and the
 * same log read back from storage differ in key order and in zero values.
 */
export function sameStoredLog(a: LogState, b: LogState): boolean {
  return storedForm(a) === storedForm(b);
}

function storedForm(state: LogState): string {
  return JSON.stringify(parseLog(state));
}

export function parseLog(value: unknown): LogState | null {
  if (!isRecord(value)) return null;
  if (value.version !== undefined && value.version !== 1) return null;
  if (value.entries !== undefined && !Array.isArray(value.entries)) return null;
  const locale = parseLocale(value.locale);
  const skyTheme = parseSkyTheme(value.skyTheme);
  const baby = parseBaby(value.baby);
  const routine = parseRoutine(value.routine);
  const eventTypes = parseEventTypes(value.eventTypes);
  const reminders = parseReminders(value.reminders, eventTypes);
  const typesById = new Map(eventTypes.map((type) => [type.id, type]));
  const seen = new Set<string>();
  const entries: LogEntry[] = [];
  if (Array.isArray(value.entries)) {
    for (const item of value.entries) {
      const entry = parseEntry(item, typesById);
      // The shape is read here; what an entry must hold, whoever wrote it, is entryProblem's.
      if (!entry || entryProblem(entry) !== null || seen.has(entry.id)) continue;
      seen.add(entry.id);
      entries.push(entry);
    }
  }
  return { locale, skyTheme, baby, routine, reminders, eventTypes, entries };
}

function parseLocale(value: unknown): Locale {
  return value === "en" ? "en" : "pt";
}

function parseSkyTheme(value: unknown): SkyTheme {
  return SKY_THEMES.find((theme) => theme === value) ?? "auto";
}

function parseBaby(value: unknown): BabyProfile {
  if (!isRecord(value)) return { name: "", birthDate: null };
  const name = typeof value.name === "string" ? fitText(value.name, 80) : "";
  const birthDate =
    typeof value.birthDate === "string" && isBirthDate(value.birthDate)
      ? value.birthDate
      : null;
  return { name, birthDate };
}

function parseEventTypes(value: unknown): EventType[] {
  if (!Array.isArray(value)) return [];
  const types: EventType[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (types.length >= 12) break;
    if (!isRecord(item) || !isId(item.id) || seen.has(item.id)) continue;
    if (!isEventIcon(item.icon) || typeof item.name !== "string") continue;
    const name = fitText(item.name, 40);
    if (!name) continue;
    seen.add(item.id);
    const color = isEventColor(item.color) && item.color !== "white" ? item.color : null;
    types.push({
      id: item.id,
      name,
      icon: item.icon,
      ...(color ? { color } : {}),
      ...(item.amount === true ? { amount: true as const } : {}),
      timed: item.timed === true,
    });
  }
  return types;
}

function parseEntry(value: unknown, typesById: Map<string, EventType>): LogEntry | null {
  if (!isRecord(value) || typeof value.kind !== "string") return null;
  if (value.kind === "sleep") return parseSleep(value);
  if (value.kind === "breast") return parseBreast(value);
  if (value.kind === "medicine") return parseMedicine(value);
  if (value.kind === "diaper") return parseDiaper(value);
  if (value.kind === "health") return parseHealth(value);
  if (value.kind === "custom") return parseCustom(value, typesById);
  return null;
}

function parseSleep(value: Record<string, unknown>): SleepEntry | null {
  if (!isId(value.id) || !isIso(value.startedAt)) return null;
  if (value.endedAt !== null && value.endedAt !== undefined && !isIso(value.endedAt)) {
    return null;
  }
  const endedAt = isIso(value.endedAt) ? value.endedAt : null;
  const pausedMs =
    typeof value.pausedMs === "number" && Number.isFinite(value.pausedMs) && value.pausedMs > 0
      ? value.pausedMs
      : 0;
  return {
    id: value.id,
    kind: "sleep",
    startedAt: value.startedAt,
    endedAt,
    ...(pausedMs > 0 ? { pausedMs } : {}),
    ...(value.sleepKind === "nap" || value.sleepKind === "night" ? { sleepKind: value.sleepKind } : {}),
    note: noteOf(value.note),
  };
}

function parseBreast(value: Record<string, unknown>): BreastEntry | null {
  if (!isId(value.id) || !isIso(value.startedAt)) return null;
  if (value.endedAt !== null && value.endedAt !== undefined && !isIso(value.endedAt)) {
    return null;
  }
  if (!Array.isArray(value.runs)) return null;
  const runs: SideRun[] = [];
  for (const item of value.runs) {
    const run = parseSideRun(item);
    if (!run) return null;
    runs.push(run);
  }
  const endedAt = isIso(value.endedAt) ? value.endedAt : null;
  return {
    id: value.id,
    kind: "breast",
    startedAt: value.startedAt,
    endedAt,
    runs,
    note: noteOf(value.note),
  };
}

function parseSideRun(value: unknown): SideRun | null {
  if (!isRecord(value) || !isSide(value.side) || !isIso(value.startedAt)) return null;
  if (value.endedAt !== null && value.endedAt !== undefined && !isIso(value.endedAt)) {
    return null;
  }
  const endedAt = isIso(value.endedAt) ? value.endedAt : null;
  return {
    side: value.side,
    startedAt: value.startedAt,
    endedAt,
  };
}

function parseMedicine(value: Record<string, unknown>): MedicineEntry | null {
  if (!isId(value.id) || !isIso(value.at) || !isDoseUnit(value.unit)) return null;
  if (typeof value.name !== "string" || !value.name.trim()) return null;
  if (!isStorableAmount(value.amount)) return null;
  return {
    id: value.id,
    kind: "medicine",
    at: value.at,
    name: fitText(value.name, 80),
    amount: value.amount,
    unit: value.unit,
    note: noteOf(value.note),
  };
}

function parseDiaper(value: Record<string, unknown>): DiaperEntry | null {
  if (!isId(value.id) || !isIso(value.at) || !isDiaperCondition(value.condition)) {
    return null;
  }
  return {
    id: value.id,
    kind: "diaper",
    at: value.at,
    condition: value.condition,
    note: noteOf(value.note),
  };
}

function parseCustom(
  value: Record<string, unknown>,
  typesById: Map<string, EventType>,
): CustomEntry | null {
  if (!isId(value.id) || !isId(value.typeId)) return null;
  const eventType = typesById.get(value.typeId);
  if (!eventType) return null;
  // The type's timer setting decides how new entries are logged, not how old ones are read:
  // turning it on or off keeps every entry as it was logged (updateEventType).
  if (isIso(value.startedAt)) {
    if (value.endedAt !== null && value.endedAt !== undefined && !isIso(value.endedAt)) {
      return null;
    }
    const endedAt = isIso(value.endedAt) ? value.endedAt : null;
    return {
      id: value.id,
      kind: "custom",
      mode: "timer",
      typeId: value.typeId,
      startedAt: value.startedAt,
      endedAt,
      ...measureOf(value.amount, eventType),
      note: noteOf(value.note),
    };
  }
  if (!isIso(value.at)) return null;
  return {
    id: value.id,
    kind: "custom",
    mode: "instant",
    typeId: value.typeId,
    at: value.at,
    ...measureOf(value.amount, eventType),
    note: noteOf(value.note),
  };
}

/** A stored amount, kept only on a type that takes one and only when the store can hold it. */
function measureOf(value: unknown, eventType: EventType): { amount?: Measure } {
  if (!eventType.amount || !isRecord(value)) return {};
  if (!isStorableAmount(value.value) || !isAmountUnit(value.unit)) return {};
  return { amount: { value: value.value, unit: value.unit } };
}

function parseHealth(value: Record<string, unknown>): HealthEntry | null {
  if (!isId(value.id) || !isIso(value.at)) return null;
  if (typeof value.title !== "string" || !value.title.trim()) return null;
  return {
    id: value.id,
    kind: "health",
    at: value.at,
    title: fitText(value.title, 80),
    note: noteOf(value.note),
  };
}

function defaultStorage(): StorageLike {
  if (typeof localStorage === "undefined") {
    return {
      getItem: () => null,
      setItem: () => undefined,
    };
  }
  return localStorage;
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

const isSide = (value: unknown): value is Side => isOneOf(SIDES, value);
const isDoseUnit = (value: unknown): value is DoseUnit => isOneOf(DOSE_UNITS, value);
const isDiaperCondition = (value: unknown): value is DiaperCondition => isOneOf(DIAPER_CONDITIONS, value);

function noteOf(value: unknown): string {
  return typeof value === "string" ? fitText(value, 3000) : "";
}

/**
 * Stored text read back as the log holds it (isStoredText): trimmed, cut to `max`, and trimmed
 * again, since a cut can end on a space. Loading repairs; a change refuses instead.
 */
function fitText(value: string, max: number): string {
  return value.trim().slice(0, max).trimEnd();
}
