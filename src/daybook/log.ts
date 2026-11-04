import { isStorableAmount } from "./amount.ts";
import { isBirthDate, startOfDay } from "../lib/time.ts";
import type {
  BabyProfile,
  BreastEntry,
  CustomEntry,
  DaybookEntry,
  DaybookState,
  DiaperCondition,
  DoseUnit,
  EventColor,
  EventIcon,
  EventType,
  Measure,
  Locale,
  Side,
  SideRun,
  SkyTheme,
  SleepEntry,
} from "./types.ts";
import { isAmountUnit, isEventColor, isEventIcon } from "./types.ts";

/** An amount this type can hold, as given: absent, or a storable value in a known unit. */
function measureFits(type: EventType, amount: Measure | null | undefined): boolean {
  if (amount === undefined || amount === null) return true;
  return type.amount === true && isStorableAmount(amount.value) && isAmountUnit(amount.unit);
}

/** The entry with its amount after an edit: undefined keeps it, null clears it. */
function withMeasure<T extends { amount?: Measure }>(entry: T, amount: Measure | null | undefined): T {
  const next = { ...entry };
  const measure = amount === undefined ? entry.amount : amount;
  if (measure) next.amount = { value: measure.value, unit: measure.unit };
  else delete next.amount;
  return next;
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const MAX_EVENT_TYPES = 12;
export const EVENT_TYPE_NAME_MAX = 40;

function eventTypeName(value: string): string {
  return value.trim().slice(0, EVENT_TYPE_NAME_MAX);
}

function sameEventTypeName(left: string, right: string): boolean {
  return left.localeCompare(right, undefined, { sensitivity: "accent" }) === 0;
}

function trimNote(note: string): string {
  return note.trim().slice(0, 3000);
}

function trimName(value: string): string {
  return value.trim().slice(0, 80);
}

function instantAt(at: string, now: Date): string {
  const parsed = Date.parse(at);
  if (Number.isNaN(parsed) || parsed > now.getTime()) return now.toISOString();
  return at;
}

/**
 * The time an edited instant is saved with. A time the form left as stored stays exactly as
 * stored, even when it is ahead of this clock (the assistant inbox allows a few minutes of
 * skew, and another device's clock may run ahead): saving a note is not a request to move it.
 * A time the parent changed is held to the same rule as a new one.
 */
function editedInstantAt(stored: string, at: string, now: Date): string {
  return at === stored ? stored : instantAt(at, now);
}

export type InstantDraft =
  | {
      kind: "medicine";
      name: string;
      amount: number;
      unit: DoseUnit;
      at: string;
      note: string;
    }
  | {
      kind: "diaper";
      condition?: DiaperCondition;
      at: string;
      note: string;
    }
  | {
      kind: "health";
      title: string;
      at: string;
      note: string;
    };

function isValidStart(
  startedAt: string,
  now: Date,
  endedAt: string | null,
): boolean {
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs) || startMs > now.getTime()) return false;
  if (endedAt !== null && startMs > Date.parse(endedAt)) return false;
  return true;
}

function isValidEnd(endedAt: string, startedAt: string, now: Date): boolean {
  const endMs = Date.parse(endedAt);
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(endMs) || Number.isNaN(startMs)) return false;
  if (endMs > now.getTime()) return false;
  if (endMs < startMs) return false;
  return true;
}

function nextIntervalTimes(
  entry: { startedAt: string; endedAt: string | null },
  input: { startedAt: string; endedAt?: string },
  now: Date,
): { startedAt: string; endedAt: string | null } {
  if (entry.endedAt === null) {
    return {
      startedAt: isValidStart(input.startedAt, now, null)
        ? input.startedAt
        : entry.startedAt,
      endedAt: null,
    };
  }
  const proposedEnd = input.endedAt ?? entry.endedAt;
  if (
    isValidStart(input.startedAt, now, proposedEnd) &&
    isValidEnd(proposedEnd, input.startedAt, now)
  ) {
    return { startedAt: input.startedAt, endedAt: proposedEnd };
  }
  if (isValidStart(input.startedAt, now, entry.endedAt)) {
    return { startedAt: input.startedAt, endedAt: entry.endedAt };
  }
  if (isValidEnd(proposedEnd, entry.startedAt, now)) {
    return { startedAt: entry.startedAt, endedAt: proposedEnd };
  }
  return { startedAt: entry.startedAt, endedAt: entry.endedAt };
}

// When a hand-edited log holds more than one open entry, the latest start is the one
// the now card shows, so it is also the one stop and quick-log act on.
function latestOpen<T extends SleepEntry | BreastEntry>(
  entries: readonly DaybookEntry[],
  kind: T["kind"],
): T | null {
  let chosen: T | null = null;
  let chosenStartMs = -Infinity;
  for (const entry of entries) {
    if (entry.kind !== kind || entry.endedAt !== null) continue;
    const startedMs = Date.parse(entry.startedAt);
    if (chosen === null || startedMs > chosenStartMs) {
      chosen = entry as T;
      chosenStartMs = startedMs;
    }
  }
  return chosen;
}

export function openSleep(state: DaybookState): SleepEntry | null {
  return latestOpen<SleepEntry>(state.entries, "sleep");
}

export function openBreast(state: DaybookState): BreastEntry | null {
  return latestOpen<BreastEntry>(state.entries, "breast");
}

export function activeSide(entry: BreastEntry): Side | null {
  const openRun = entry.runs.find((run) => run.endedAt === null);
  return openRun ? openRun.side : null;
}

export function sideTotals(
  entry: BreastEntry,
  now: Date,
): { left: number; right: number } {
  const totals = { left: 0, right: 0 };
  for (const run of entry.runs) {
    const startMs = Date.parse(run.startedAt);
    const endMs = run.endedAt ? Date.parse(run.endedAt) : now.getTime();
    totals[run.side] += Math.max(0, endMs - startMs);
  }
  return totals;
}

function latestRunEnd(runs: SideRun[]): string | null {
  let latest: string | null = null;
  for (const run of runs) {
    if (!run.endedAt) continue;
    if (!latest || Date.parse(run.endedAt) > Date.parse(latest)) {
      latest = run.endedAt;
    }
  }
  return latest;
}

function feedingMs(runs: SideRun[], now: Date): number {
  let total = 0;
  for (const run of runs) {
    const startMs = Date.parse(run.startedAt);
    const endMs = run.endedAt ? Date.parse(run.endedAt) : now.getTime();
    total += Math.max(0, endMs - startMs);
  }
  return total;
}

export function pauseDurationMs(entry: BreastEntry, now: Date): number {
  const start = Date.parse(entry.startedAt);
  const latest = latestRunEnd(entry.runs);
  const end = entry.endedAt
    ? Date.parse(entry.endedAt)
    : latest
      ? Date.parse(latest)
      : now.getTime();
  return Math.max(0, end - start - feedingMs(entry.runs, now));
}

function breastSessionEnd(
  startedAt: string,
  runs: SideRun[],
  pauseMs: number | undefined,
  now: Date,
): string | null {
  const latest = latestRunEnd(runs);
  if (!latest) return null;
  if (pauseMs === undefined) return latest;
  const proposed = Date.parse(startedAt) + feedingMs(runs, now) + pauseMs;
  if (Number.isNaN(proposed)) return latest;
  const endMs = Math.min(Math.max(proposed, Date.parse(latest)), now.getTime());
  return new Date(endMs).toISOString();
}

function pauseOpenRun(runs: SideRun[], now: Date): SideRun[] {
  return runs.map((run) =>
    run.endedAt === null ? { ...run, endedAt: now.toISOString() } : run,
  );
}

export function startSleep(state: DaybookState, now: Date): DaybookState {
  if (openSleep(state)) return state;
  const entry: SleepEntry = {
    id: newId(),
    kind: "sleep",
    startedAt: now.toISOString(),
    endedAt: null,
    note: "",
  };
  return { ...state, entries: [...state.entries, entry] };
}

export function createCompletedSleep(
  state: DaybookState,
  startedAt: string,
  endedAt: string,
  now: Date,
  note = "",
): DaybookState {
  if (openSleep(state)) return state;
  if (!isValidStart(startedAt, now, endedAt)) return state;
  if (!isValidEnd(endedAt, startedAt, now)) return state;
  const entry: SleepEntry = {
    id: newId(),
    kind: "sleep",
    startedAt,
    endedAt,
    note: trimNote(note),
  };
  return { ...state, entries: [...state.entries, entry] };
}

export function stopSleep(
  state: DaybookState,
  id: string,
  now: Date,
): DaybookState {
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "sleep" && entry.endedAt === null
        ? { ...entry, endedAt: now.toISOString() }
        : entry,
    ),
  };
}

/** How long the baby slept: start to end (or now), less the pause. */
export function sleepActiveMs(entry: SleepEntry, now: Date): number {
  const end = entry.endedAt ? Date.parse(entry.endedAt) : now.getTime();
  return Math.max(0, end - Date.parse(entry.startedAt) - (entry.pausedMs ?? 0));
}

/** Takes a stopped sleep back up. The time it stood stopped becomes its pause. */
export function resumeSleep(state: DaybookState, id: string, now: Date): DaybookState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "sleep" || current.endedAt === null) return state;
  if (openSleep(state)) return state;
  const gapMs = Math.max(0, now.getTime() - Date.parse(current.endedAt));
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "sleep"
        ? { ...entry, endedAt: null, pausedMs: (entry.pausedMs ?? 0) + gapMs }
        : entry,
    ),
  };
}

export function continueSide(
  state: DaybookState,
  id: string,
  side: Side,
  now: Date,
): DaybookState {
  const current = state.entries.find(
    (entry) => entry.id === id && entry.kind === "breast",
  );
  if (!current || current.kind !== "breast") return state;
  const otherOpen = openBreast(state);
  if (otherOpen && otherOpen.id !== id) return state;
  if (activeSide(current) === side) return state;
  const runs = pauseOpenRun(current.runs, now);
  runs.push({ side, startedAt: now.toISOString(), endedAt: null });
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "breast"
        ? { ...entry, runs, endedAt: null }
        : entry,
    ),
  };
}

export function startSide(
  state: DaybookState,
  side: Side,
  now: Date,
): DaybookState {
  const open = openBreast(state);
  if (!open) {
    const entry: BreastEntry = {
      id: newId(),
      kind: "breast",
      startedAt: now.toISOString(),
      endedAt: null,
      runs: [{ side, startedAt: now.toISOString(), endedAt: null }],
      note: "",
    };
    return { ...state, entries: [...state.entries, entry] };
  }
  const running = activeSide(open);
  if (running === side) return state;
  const runs = pauseOpenRun(open.runs, now);
  runs.push({ side, startedAt: now.toISOString(), endedAt: null });
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === open.id && entry.kind === "breast"
        ? { ...entry, runs }
        : entry,
    ),
  };
}

export function pauseBreast(
  state: DaybookState,
  id: string,
  now: Date,
): DaybookState {
  return {
    ...state,
    entries: state.entries.map((entry) => {
      if (entry.id !== id || entry.kind !== "breast") return entry;
      return { ...entry, runs: pauseOpenRun(entry.runs, now) };
    }),
  };
}

export function stopBreast(
  state: DaybookState,
  id: string,
  now: Date,
): DaybookState {
  return {
    ...state,
    entries: state.entries.map((entry) => {
      if (entry.id !== id || entry.kind !== "breast" || entry.endedAt !== null) {
        return entry;
      }
      const runs = pauseOpenRun(entry.runs, now);
      const endedAt =
        breastSessionEnd(entry.startedAt, runs, undefined, now) ?? now.toISOString();
      return { ...entry, runs, endedAt };
    }),
  };
}

/**
 * Whether a feed can start at `startedAt`: not in the future, and no later than the end of
 * the first side, which the start is. A run that ends before it starts is dropped on load.
 */
export function canStartBreastAt(entry: BreastEntry, startedAt: string, now: Date): boolean {
  const firstEnd = entry.runs[0]?.endedAt ?? null;
  return isValidStart(startedAt, now, firstEnd);
}

export function saveTimed(
  state: DaybookState,
  id: string,
  input: { note: string; startedAt: string; endedAt?: string; pauseMs?: number },
  now: Date,
): DaybookState {
  return {
    ...state,
    entries: state.entries.map((entry) => {
      if (entry.id !== id || (entry.kind !== "sleep" && entry.kind !== "breast")) {
        return entry;
      }
      const note = trimNote(input.note);
      if (entry.kind === "sleep") {
        const times = nextIntervalTimes(entry, input, now);
        const endMs = times.endedAt ? Date.parse(times.endedAt) : now.getTime();
        const spanMs = Math.max(0, endMs - Date.parse(times.startedAt));
        const pausedMs = Math.max(0, Math.min(input.pauseMs ?? entry.pausedMs ?? 0, spanMs));
        const saved: SleepEntry = { ...entry, note, ...times };
        if (pausedMs > 0) saved.pausedMs = pausedMs;
        else delete saved.pausedMs;
        return saved;
      }
      const nextStart = canStartBreastAt(entry, input.startedAt, now)
        ? input.startedAt
        : entry.startedAt;
      const runs =
        nextStart !== entry.startedAt && entry.runs.length > 0
          ? [{ ...entry.runs[0], startedAt: nextStart }, ...entry.runs.slice(1)]
          : entry.runs;
      const openRun = runs.some((run) => run.endedAt === null);
      return {
        ...entry,
        note,
        startedAt: nextStart,
        runs,
        endedAt: openRun ? null : breastSessionEnd(nextStart, runs, input.pauseMs, now),
      };
    }),
  };
}

/** A finished feed as the parent types it: when it began and how long each side and the pause took. */
export type BreastTimes = {
  startedAt: string;
  leftMs: number;
  rightMs: number;
  pauseMs: number;
};

/**
 * The runs and end a feed with these times stores. A feed whose sides keep their lengths moves as a
 * whole, so the sides it took turns on stay as they were. A side that changes length lays the
 * feed out again: the sides in the order they were first fed (`order`), back to back, with the
 * pause between them, or after the one side that was fed.
 */
export function planBreast(
  times: BreastTimes,
  order: readonly Side[],
  before: { startedAt: string; runs: SideRun[]; totals: { left: number; right: number } } | null,
): { runs: SideRun[]; endedAt: string } {
  const startMs = Date.parse(times.startedAt);
  const iso = (ms: number) => new Date(ms).toISOString();
  if (
    before &&
    before.totals.left === times.leftMs &&
    before.totals.right === times.rightMs &&
    before.runs.every((run) => run.endedAt !== null)
  ) {
    const shift = startMs - Date.parse(before.startedAt);
    const runs = before.runs.map((run) => ({
      ...run,
      startedAt: iso(Date.parse(run.startedAt) + shift),
      endedAt: iso(Date.parse(run.endedAt as string) + shift),
    }));
    const endMs = startMs + times.leftMs + times.rightMs + times.pauseMs;
    const lastRunEnd = Math.max(...runs.map((run) => Date.parse(run.endedAt as string)));
    // A pause shorter than the gaps between the turns no longer fits them.
    if (endMs >= lastRunEnd) return { runs, endedAt: iso(endMs) };
  }
  const sides = [...order, ...(["left", "right"] as const)].filter(
    (side, index, all) => all.indexOf(side) === index,
  );
  const fed = sides.filter((side) => (side === "left" ? times.leftMs : times.rightMs) > 0);
  const runs: SideRun[] = [];
  let at = startMs;
  fed.forEach((side, index) => {
    const length = side === "left" ? times.leftMs : times.rightMs;
    runs.push({ side, startedAt: iso(at), endedAt: iso(at + length) });
    at += length;
    if (index === 0 && fed.length > 1) at += times.pauseMs;
  });
  if (fed.length < 2) at += times.pauseMs;
  return { runs, endedAt: iso(at) };
}

/** Why a feed cannot be stored with these times, or null. Nothing is clamped to make it fit. */
export function breastTimesProblem(
  times: BreastTimes,
  now: Date,
): "form.breastEmpty" | "form.timeFuture" | "form.breastEndFuture" | null {
  const startMs = Date.parse(times.startedAt);
  if (times.leftMs + times.rightMs <= 0) return "form.breastEmpty";
  if (Number.isNaN(startMs) || startMs > now.getTime()) return "form.timeFuture";
  const lengths = [times.leftMs, times.rightMs, times.pauseMs];
  if (lengths.some((ms) => !Number.isInteger(ms) || ms < 0)) return "form.breastEmpty";
  if (startMs + times.leftMs + times.rightMs + times.pauseMs > now.getTime()) {
    return "form.breastEndFuture";
  }
  return null;
}

function sidesInOrder(runs: SideRun[]): Side[] {
  return runs.map((run) => run.side).filter((side, index, all) => all.indexOf(side) === index);
}

/** Stores new times and a note on a finished feed. Times it cannot hold change nothing. */
export function rewriteBreast(
  state: DaybookState,
  id: string,
  input: BreastTimes & { note: string },
  now: Date,
): DaybookState {
  const entry = state.entries.find(
    (item): item is BreastEntry => item.id === id && item.kind === "breast",
  );
  if (!entry || entry.endedAt === null || breastTimesProblem(input, now)) return state;
  const plan = planBreast(input, sidesInOrder(entry.runs), {
    startedAt: entry.startedAt,
    runs: entry.runs,
    totals: sideTotals(entry, now),
  });
  const saved: BreastEntry = {
    ...entry,
    note: trimNote(input.note),
    startedAt: input.startedAt,
    runs: plan.runs,
    endedAt: plan.endedAt,
  };
  return {
    ...state,
    entries: state.entries.map((item) => (item.id === id ? saved : item)),
  };
}

/** Logs a feed that already happened, as typed. Not while another feed is going. */
export function createCompletedBreast(
  state: DaybookState,
  input: BreastTimes & { note: string; first: Side },
  now: Date,
): DaybookState {
  if (openBreast(state) || breastTimesProblem(input, now)) return state;
  const plan = planBreast(input, [input.first], null);
  const entry: BreastEntry = {
    id: newId(),
    kind: "breast",
    startedAt: input.startedAt,
    endedAt: plan.endedAt,
    runs: plan.runs,
    note: trimNote(input.note),
  };
  return { ...state, entries: [...state.entries, entry] };
}

export function deleteEntry(state: DaybookState, id: string): DaybookState {
  return {
    ...state,
    entries: state.entries.filter((entry) => entry.id !== id),
  };
}

export function createInstant(
  state: DaybookState,
  draft: InstantDraft,
  now: Date,
): DaybookState {
  if (draft.kind === "medicine") {
    if (!trimName(draft.name)) return state;
    if (!isStorableAmount(draft.amount)) return state;
    return {
      ...state,
      entries: [
        ...state.entries,
        {
          id: newId(),
          kind: "medicine",
          at: instantAt(draft.at, now),
          name: trimName(draft.name),
          amount: draft.amount,
          unit: draft.unit,
          note: trimNote(draft.note),
        },
      ],
    };
  }
  if (draft.kind === "diaper") {
    if (!draft.condition) return state;
    return {
      ...state,
      entries: [
        ...state.entries,
        {
          id: newId(),
          kind: "diaper",
          at: instantAt(draft.at, now),
          condition: draft.condition,
          note: trimNote(draft.note),
        },
      ],
    };
  }
  if (!trimName(draft.title)) return state;
  return {
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "health",
        at: instantAt(draft.at, now),
        title: trimName(draft.title),
        note: trimNote(draft.note),
      },
    ],
  };
}

export function updateInstant(
  state: DaybookState,
  id: string,
  draft: InstantDraft,
  now: Date,
): DaybookState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== draft.kind) return state;
  if (draft.kind === "medicine") {
    if (!trimName(draft.name) || !isStorableAmount(draft.amount)) return state;
    return {
      ...state,
      entries: state.entries.map((entry) =>
        entry.id === id && entry.kind === "medicine"
          ? {
              ...entry,
              at: editedInstantAt(entry.at, draft.at, now),
              name: trimName(draft.name),
              amount: draft.amount,
              unit: draft.unit,
              note: trimNote(draft.note),
            }
          : entry,
      ),
    };
  }
  if (draft.kind === "diaper") {
    if (!draft.condition) return state;
    const condition = draft.condition;
    return {
      ...state,
      entries: state.entries.map((entry) =>
        entry.id === id && entry.kind === "diaper"
          ? {
              ...entry,
              at: editedInstantAt(entry.at, draft.at, now),
              condition,
              note: trimNote(draft.note),
            }
          : entry,
      ),
    };
  }
  if (!trimName(draft.title)) return state;
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "health"
        ? {
            ...entry,
            at: editedInstantAt(entry.at, draft.at, now),
            title: trimName(draft.title),
            note: trimNote(draft.note),
          }
        : entry,
    ),
  };
}

export function saveBaby(
  state: DaybookState,
  baby: BabyProfile,
  today: Date,
): DaybookState {
  const name = trimName(baby.name);
  let birthDate = state.baby.birthDate;
  if (baby.birthDate && isBirthDate(baby.birthDate)) {
    const [year, month, day] = baby.birthDate.split("-").map(Number);
    const candidate = new Date(year, month - 1, day);
    if (candidate.getTime() <= startOfDay(today).getTime()) {
      birthDate = baby.birthDate;
    }
  }
  return { ...state, baby: { name, birthDate } };
}

export function setLocale(state: DaybookState, locale: Locale): DaybookState {
  return { ...state, locale };
}

export function setSkyTheme(state: DaybookState, skyTheme: SkyTheme): DaybookState {
  if (state.skyTheme === skyTheme) return state;
  return { ...state, skyTheme };
}

export function addEventType(
  state: DaybookState,
  input: { name: string; icon: EventIcon; color?: EventColor; amount?: boolean; timed?: boolean },
): DaybookState {
  const name = eventTypeName(input.name);
  if (!name || !isEventIcon(input.icon)) return state;
  if (input.color !== undefined && !isEventColor(input.color)) return state;
  const color = input.color && input.color !== "white" ? input.color : null;
  if (state.eventTypes.length >= MAX_EVENT_TYPES) return state;
  if (state.eventTypes.some((type) => sameEventTypeName(type.name, name))) return state;
  return {
    ...state,
    eventTypes: [
      ...state.eventTypes,
      {
        id: newId(),
        name,
        icon: input.icon,
        ...(color ? { color } : {}),
        ...(input.amount === true ? { amount: true as const } : {}),
        timed: input.timed === true,
      },
    ],
  };
}

export type EventTypeInput = {
  name: string;
  icon: EventIcon;
  color?: EventColor;
  amount?: boolean;
  timed?: boolean;
};

/** A timer of this type that has not been stopped. */
export function hasRunningTimer(state: DaybookState, typeId: string): boolean {
  return state.entries.some(
    (entry) =>
      entry.kind === "custom" && entry.typeId === typeId && entry.mode === "timer" && entry.endedAt === null,
  );
}

/**
 * How many logged entries of this type an update would rewrite: each one that changes between an
 * instant and a timer, and each amount the type would no longer take.
 */
export function eventTypeUpdateCost(state: DaybookState, id: string, input: EventTypeInput): number {
  const type = state.eventTypes.find((item) => item.id === id);
  if (!type) return 0;
  const retimed = type.timed !== (input.timed === true);
  const dropsAmount = type.amount === true && input.amount !== true;
  return state.entries.filter(
    (entry) =>
      entry.kind === "custom" && entry.typeId === id && (retimed || (dropsAmount && entry.amount)),
  ).length;
}

/**
 * Changes a type's name, icon, colour, amount and timer. Its entries follow, so none is lost when
 * the log is read back: an instant becomes a timer that starts and ends at that moment, a timer
 * becomes an instant at its start, and amounts go when the type stops taking them. A type with a
 * timer still running keeps its timer: that change is refused.
 */
export function updateEventType(state: DaybookState, id: string, input: EventTypeInput): DaybookState {
  const type = state.eventTypes.find((item) => item.id === id);
  if (!type) return state;
  const name = eventTypeName(input.name);
  if (!name || !isEventIcon(input.icon)) return state;
  if (input.color !== undefined && !isEventColor(input.color)) return state;
  if (state.eventTypes.some((other) => other.id !== id && sameEventTypeName(other.name, name))) {
    return state;
  }
  const timed = input.timed === true;
  if (type.timed && !timed && hasRunningTimer(state, id)) return state;
  const color = input.color && input.color !== "white" ? input.color : null;
  const next: EventType = {
    id,
    name,
    icon: input.icon,
    ...(color ? { color } : {}),
    ...(input.amount === true ? { amount: true as const } : {}),
    timed,
  };
  if (JSON.stringify(next) === JSON.stringify(type)) return state;
  const entries = state.entries.map((entry) => {
    if (entry.kind !== "custom" || entry.typeId !== id) return entry;
    const amount = next.amount && entry.amount ? { amount: entry.amount } : {};
    const base = { id: entry.id, kind: "custom" as const, typeId: id, ...amount, note: entry.note };
    const moved: CustomEntry = timed
      ? entry.mode === "timer"
        ? { ...base, mode: "timer", startedAt: entry.startedAt, endedAt: entry.endedAt }
        : { ...base, mode: "timer", startedAt: entry.at, endedAt: entry.at }
      : { ...base, mode: "instant", at: entry.mode === "timer" ? entry.startedAt : entry.at };
    return moved;
  });
  return {
    ...state,
    eventTypes: state.eventTypes.map((item) => (item.id === id ? next : item)),
    entries,
  };
}

export function removeEventType(state: DaybookState, id: string): DaybookState {
  if (!state.eventTypes.some((type) => type.id === id)) return state;
  return {
    ...state,
    eventTypes: state.eventTypes.filter((type) => type.id !== id),
    entries: state.entries.filter((entry) => entry.kind !== "custom" || entry.typeId !== id),
  };
}

export function createCustomEntry(
  state: DaybookState,
  draft: { typeId: string; at: string; amount?: Measure | null; note: string },
  now: Date,
): DaybookState {
  const type = state.eventTypes.find((item) => item.id === draft.typeId);
  if (!type || type.timed) return state;
  if (!measureFits(type, draft.amount)) return state;
  return {
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "custom",
        mode: "instant",
        typeId: draft.typeId,
        at: instantAt(draft.at, now),
        ...(draft.amount ? { amount: { value: draft.amount.value, unit: draft.amount.unit } } : {}),
        note: trimNote(draft.note),
      },
    ],
  };
}

/** A timed custom entry that already happened, typed in with its start and end. */
export function createCompletedCustomTimer(
  state: DaybookState,
  draft: { typeId: string; startedAt: string; endedAt: string; amount?: Measure | null; note: string },
  now: Date,
): DaybookState {
  const type = state.eventTypes.find((item) => item.id === draft.typeId);
  if (!type?.timed || !measureFits(type, draft.amount)) return state;
  if (!isValidStart(draft.startedAt, now, draft.endedAt)) return state;
  if (!isValidEnd(draft.endedAt, draft.startedAt, now)) return state;
  // A span of no length would be stored but drawn nowhere: Dia and Semana skip it.
  if (Date.parse(draft.endedAt) === Date.parse(draft.startedAt)) return state;
  return {
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "custom",
        mode: "timer",
        typeId: draft.typeId,
        startedAt: draft.startedAt,
        endedAt: draft.endedAt,
        ...(draft.amount ? { amount: { value: draft.amount.value, unit: draft.amount.unit } } : {}),
        note: trimNote(draft.note),
      },
    ],
  };
}

export function startCustomTimer(
  state: DaybookState,
  typeId: string,
  now: Date,
): DaybookState {
  const type = state.eventTypes.find((item) => item.id === typeId);
  if (!type?.timed) return state;
  const alreadyOpen = state.entries.some(
    (entry) =>
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.typeId === typeId &&
      entry.endedAt === null,
  );
  if (alreadyOpen) return state;
  return {
    ...state,
    entries: [
      ...state.entries,
      {
        id: newId(),
        kind: "custom",
        mode: "timer",
        typeId,
        startedAt: now.toISOString(),
        endedAt: null,
        note: "",
      },
    ],
  };
}

export function stopCustomTimer(
  state: DaybookState,
  id: string,
  now: Date,
): DaybookState {
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id &&
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.endedAt === null
        ? { ...entry, endedAt: now.toISOString() }
        : entry,
    ),
  };
}

export function resumeCustomTimer(state: DaybookState, id: string): DaybookState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "custom" || current.mode !== "timer") return state;
  if (current.endedAt === null) return state;
  const alreadyOpen = state.entries.some(
    (entry) =>
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.typeId === current.typeId &&
      entry.endedAt === null,
  );
  if (alreadyOpen) return state;
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "custom" && entry.mode === "timer"
        ? { ...entry, endedAt: null }
        : entry,
    ),
  };
}

export function saveCustomTimer(
  state: DaybookState,
  id: string,
  input: { note: string; startedAt: string; endedAt?: string; amount?: Measure | null },
  now: Date,
): DaybookState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "custom" || current.mode !== "timer") return state;
  const type = state.eventTypes.find((item) => item.id === current.typeId);
  if (!type || !measureFits(type, input.amount)) return state;
  const times = nextIntervalTimes(current, input, now);
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "custom" && entry.mode === "timer"
        ? withMeasure({ ...entry, note: trimNote(input.note), ...times }, input.amount)
        : entry,
    ),
  };
}

export function updateCustomEntry(
  state: DaybookState,
  id: string,
  draft: { at: string; amount?: Measure | null; note: string },
  now: Date,
): DaybookState {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "custom" || current.mode !== "instant") return state;
  const type = state.eventTypes.find((item) => item.id === current.typeId);
  if (!type || !measureFits(type, draft.amount)) return state;
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === id && entry.kind === "custom" && entry.mode === "instant"
        ? withMeasure(
            { ...entry, at: editedInstantAt(entry.at, draft.at, now), note: trimNote(draft.note) },
            draft.amount,
          )
        : entry,
    ),
  };
}
