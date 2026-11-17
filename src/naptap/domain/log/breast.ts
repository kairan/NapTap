import type { BreastEntry, LogState, Side, SideRun } from "../types.ts";
import { openEntry } from "./open-entry.ts";
import { isValidStart, newId, trimNote } from "./shared.ts";
import type { TimedInput } from "./shared.ts";

export function openBreast(state: LogState): BreastEntry | null {
  return openEntry(state.entries, "breast");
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

export function continueSide(
  state: LogState,
  id: string,
  side: Side,
  now: Date,
): LogState {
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
  state: LogState,
  side: Side,
  now: Date,
): LogState {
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
  state: LogState,
  id: string,
  now: Date,
): LogState {
  return {
    ...state,
    entries: state.entries.map((entry) => {
      if (entry.id !== id || entry.kind !== "breast") return entry;
      return { ...entry, runs: pauseOpenRun(entry.runs, now) };
    }),
  };
}

export function stopBreast(
  state: LogState,
  id: string,
  now: Date,
): LogState {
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

/** The feed as `saveTimed` stores it: a start that cannot hold is ignored, and the end follows the runs. */
export function saveBreastTimes(entry: BreastEntry, input: TimedInput, note: string, now: Date): BreastEntry {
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
  state: LogState,
  id: string,
  input: BreastTimes & { note: string },
  now: Date,
): LogState {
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
  state: LogState,
  input: BreastTimes & { note: string; first: Side },
  now: Date,
): LogState {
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
