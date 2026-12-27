import { changed, refused, unchanged, type Change } from "../change.ts";
import type { BreastEntry, LogState, Side, SideRun } from "../types.ts";
import { openEntry } from "./open-entry.ts";
import { isStoredNote, isValidStart, newId } from "./shared.ts";

/** What a feed's edit page saves when it does not rewrite the times: the start, the pause, the note. */
export type FeedDraft = {
  note: string;
  startedAt: string;
  /** Left out while a side runs: nothing is paused then. */
  pauseMs?: number;
};

function withEntry(state: LogState, entry: BreastEntry): Change {
  return changed({ ...state, entries: state.entries.map((item) => (item.id === entry.id ? entry : item)) });
}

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
): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "breast") return refused("log.entryGone");
  const otherOpen = openBreast(state);
  if (otherOpen && otherOpen.id !== id) return refused("log.otherRunning");
  if (activeSide(current) === side) return unchanged;
  const runs = pauseOpenRun(current.runs, now);
  runs.push({ side, startedAt: now.toISOString(), endedAt: null });
  return withEntry(state, { ...current, runs, endedAt: null });
}

export function startSide(
  state: LogState,
  side: Side,
  now: Date,
): Change {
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
    return changed({ ...state, entries: [...state.entries, entry] });
  }
  if (activeSide(open) === side) return unchanged;
  const runs = pauseOpenRun(open.runs, now);
  runs.push({ side, startedAt: now.toISOString(), endedAt: null });
  return withEntry(state, { ...open, runs });
}

/**
 * Starts a feed from the new-entry page. With one going already (another tab's, which this one had
 * not seen) there is nothing to start: `startSide` would switch that feed's side instead.
 */
export function startNewFeed(state: LogState, side: Side, now: Date): Change {
  return openBreast(state) ? unchanged : startSide(state, side, now);
}

export function pauseBreast(
  state: LogState,
  id: string,
  now: Date,
): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "breast") return refused("log.entryGone");
  if (activeSide(current) === null) return unchanged;
  return withEntry(state, { ...current, runs: pauseOpenRun(current.runs, now) });
}

export function stopBreast(
  state: LogState,
  id: string,
  now: Date,
): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "breast") return refused("log.entryGone");
  if (current.endedAt !== null) return unchanged;
  const runs = pauseOpenRun(current.runs, now);
  // A paused feed ends where its last side did: Terminar does not add the pause since.
  return withEntry(state, { ...current, runs, endedAt: latestRunEnd(runs) ?? now.toISOString() });
}

/**
 * Whether a feed can start at `startedAt`: not in the future, and no later than the end of
 * the first side, which the start is. A run that ends before it starts is dropped on load.
 */
export function canStartBreastAt(entry: BreastEntry, startedAt: string, now: Date): boolean {
  const firstEnd = entry.runs[0]?.endedAt ?? null;
  return isValidStart(startedAt, now, firstEnd);
}

/**
 * Stores a new start, pause and note on a feed, as given. The first side starts with the feed, and
 * the end follows: the start, the time on the breast, then the pause. A start or end it cannot
 * hold is refused; an end left as stored stays exactly as stored.
 */
export function saveFeed(state: LogState, id: string, draft: FeedDraft, now: Date): Change {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current || current.kind !== "breast") return refused("log.entryGone");
  if (!isStoredNote(draft.note)) return refused("log.invalid");
  const startedAt = draft.startedAt;
  if (startedAt !== current.startedAt) {
    if (Number.isNaN(Date.parse(startedAt))) return refused("log.invalid");
    if (Date.parse(startedAt) > now.getTime()) return refused("form.timeFuture");
    if (!canStartBreastAt(current, startedAt, now)) return refused("form.breastStart");
  }
  const runs =
    startedAt !== current.startedAt && current.runs.length > 0
      ? [{ ...current.runs[0], startedAt }, ...current.runs.slice(1)]
      : current.runs;
  const end = feedEnd(current, startedAt, runs, draft.pauseMs, now);
  if (end !== null && typeof end === "object") return end;
  const saved: BreastEntry = { ...current, note: draft.note, startedAt, runs, endedAt: end };
  if (
    saved.note === current.note &&
    saved.startedAt === current.startedAt &&
    saved.endedAt === current.endedAt
  ) {
    return unchanged;
  }
  return withEntry(state, saved);
}

function feedEnd(
  current: BreastEntry,
  startedAt: string,
  runs: SideRun[],
  pauseMs: number | undefined,
  now: Date,
): string | null | Change {
  if (runs.some((run) => run.endedAt === null)) return null;
  const latest = latestRunEnd(runs);
  if (latest === null) return current.endedAt;
  if (pauseMs === undefined) return current.endedAt ?? latest;
  if (!Number.isFinite(pauseMs) || pauseMs < 0) return refused("log.invalid");
  const endMs = Date.parse(startedAt) + feedingMs(runs, now) + pauseMs;
  if (current.endedAt !== null && endMs === Date.parse(current.endedAt)) return current.endedAt;
  if (endMs < Date.parse(latest)) return refused("form.breastEndEarly");
  if (endMs > now.getTime()) return refused("form.breastEndFuture");
  return new Date(endMs).toISOString();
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
): Change {
  const entry = state.entries.find(
    (item): item is BreastEntry => item.id === id && item.kind === "breast",
  );
  if (!entry) return refused("log.entryGone");
  if (entry.endedAt === null || !isStoredNote(input.note)) return refused("log.invalid");
  const problem = breastTimesProblem(input, now);
  if (problem) return refused(problem);
  const plan = planBreast(input, sidesInOrder(entry.runs), {
    startedAt: entry.startedAt,
    runs: entry.runs,
    totals: sideTotals(entry, now),
  });
  const saved: BreastEntry = {
    ...entry,
    note: input.note,
    startedAt: input.startedAt,
    runs: plan.runs,
    endedAt: plan.endedAt,
  };
  return withEntry(state, saved);
}

/** Logs a feed that already happened, as typed. One going now does not stop it: it is another feed. */
export function createCompletedBreast(
  state: LogState,
  input: BreastTimes & { note: string; first: Side },
  now: Date,
): Change {
  if (!isStoredNote(input.note)) return refused("log.invalid");
  const problem = breastTimesProblem(input, now);
  if (problem) return refused(problem);
  const plan = planBreast(input, [input.first], null);
  const entry: BreastEntry = {
    id: newId(),
    kind: "breast",
    startedAt: input.startedAt,
    endedAt: plan.endedAt,
    runs: plan.runs,
    note: input.note,
  };
  return changed({ ...state, entries: [...state.entries, entry] });
}
