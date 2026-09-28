import type {
  BreastEntry,
  DaybookState,
  Side,
  SideRun,
  SleepEntry,
} from "./types.ts";

function newId(): string {
  return crypto.randomUUID();
}

function trimNote(note: string): string {
  return note.trim().slice(0, 3000);
}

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

export function openSleep(state: DaybookState): SleepEntry | null {
  for (const entry of state.entries) {
    if (entry.kind === "sleep" && entry.endedAt === null) return entry;
  }
  return null;
}

export function openBreast(state: DaybookState): BreastEntry | null {
  for (const entry of state.entries) {
    if (entry.kind === "breast" && entry.endedAt === null) return entry;
  }
  return null;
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

export function saveTimed(
  state: DaybookState,
  id: string,
  input: { note: string; startedAt: string },
  now: Date,
): DaybookState {
  return {
    ...state,
    entries: state.entries.map((entry) => {
      if (entry.id !== id || (entry.kind !== "sleep" && entry.kind !== "breast")) {
        return entry;
      }
      const note = trimNote(input.note);
      const nextStart = isValidStart(input.startedAt, now, entry.endedAt)
        ? input.startedAt
        : entry.startedAt;
      if (entry.kind === "sleep") {
        return { ...entry, note, startedAt: nextStart };
      }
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
        endedAt: openRun ? null : latestRunEnd(runs),
      };
    }),
  };
}

export function deleteEntry(state: DaybookState, id: string): DaybookState {
  return {
    ...state,
    entries: state.entries.filter((entry) => entry.id !== id),
  };
}
