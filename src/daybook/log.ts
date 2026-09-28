import type {
  DaybookEntry,
  DaybookState,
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
      return entry;
    }),
  };
}

export function deleteEntry(state: DaybookState, id: string): DaybookState {
  return {
    ...state,
    entries: state.entries.filter((entry) => entry.id !== id),
  };
}
