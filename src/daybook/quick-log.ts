import {
  createInstant,
  deleteEntry,
  openBreast,
  openSleep,
  pauseBreast,
  startSide,
  startSleep,
  stopBreast,
  stopSleep,
} from "./log.ts";
import type { DaybookEntry, DaybookState, DoseUnit, MedicineEntry } from "./types.ts";

export type QuickAction =
  | { type: "start-sleep" }
  | { type: "stop-sleep" }
  | { type: "start-side"; side: "left" | "right" }
  | { type: "end-feed" }
  | { type: "pause-feed" }
  | { type: "diaper"; condition: "wet" | "dirty" | "both" }
  | { type: "medicine" };

export type QuickUndo =
  | { kind: "delete"; id: string }
  | { kind: "replace"; entry: DaybookEntry };

export type QuickLogResult = {
  state: DaybookState;
  undo: QuickUndo | null;
  openLogger: "medicine" | null;
  // The dose a medicine tap wrote, so the toast can name it during the undo window.
  dose: { name: string; amount: number; unit: DoseUnit } | null;
};

function snapshotEntry<T extends DaybookEntry>(entry: T): T {
  return structuredClone(entry);
}

function unchanged(
  state: DaybookState,
  openLogger: QuickLogResult["openLogger"] = null,
): QuickLogResult {
  return { state, undo: null, openLogger, dose: null };
}

function newEntryId(before: DaybookState, after: DaybookState): string | null {
  const beforeIds = new Set(before.entries.map((entry) => entry.id));
  for (const entry of after.entries) {
    if (!beforeIds.has(entry.id)) return entry.id;
  }
  return null;
}

export function latestMedicineAtOrBefore(
  state: DaybookState,
  now: Date,
): MedicineEntry | null {
  const nowMs = now.getTime();
  let latest: MedicineEntry | null = null;
  let latestMs = -Infinity;
  for (const entry of state.entries) {
    if (entry.kind !== "medicine") continue;
    const atMs = Date.parse(entry.at);
    if (Number.isNaN(atMs) || atMs > nowMs) continue;
    if (atMs >= latestMs) {
      latestMs = atMs;
      latest = entry;
    }
  }
  return latest;
}

export function applyQuickUndo(state: DaybookState, undo: QuickUndo): DaybookState {
  if (undo.kind === "delete") {
    if (!state.entries.some((entry) => entry.id === undo.id)) return state;
    return deleteEntry(state, undo.id);
  }
  if (!state.entries.some((entry) => entry.id === undo.entry.id)) return state;
  return {
    ...state,
    entries: state.entries.map((entry) =>
      entry.id === undo.entry.id ? undo.entry : entry,
    ),
  };
}

export function quickLog(
  state: DaybookState,
  action: QuickAction,
  now: Date,
): QuickLogResult {
  switch (action.type) {
    case "start-sleep": {
      if (openSleep(state)) return unchanged(state);
      const next = startSleep(state, now);
      const sleep = openSleep(next);
      if (!sleep) return unchanged(next);
      return {
        state: next,
        undo: { kind: "delete", id: sleep.id },
        openLogger: null,
        dose: null,
      };
    }
    case "stop-sleep": {
      const open = openSleep(state);
      if (!open) return unchanged(state);
      const entry = snapshotEntry(open);
      const next = stopSleep(state, open.id, now);
      return {
        state: next,
        undo: { kind: "replace", entry },
        openLogger: null,
        dose: null,
      };
    }
    case "start-side": {
      const open = openBreast(state);
      if (!open) {
        const next = startSide(state, action.side, now);
        const id = newEntryId(state, next);
        return {
          state: next,
          undo: id ? { kind: "delete", id } : null,
          openLogger: null,
        dose: null,
        };
      }
      const entry = snapshotEntry(open);
      const next = startSide(state, action.side, now);
      if (next === state) return unchanged(state);
      return {
        state: next,
        undo: { kind: "replace", entry },
        openLogger: null,
        dose: null,
      };
    }
    case "end-feed": {
      const open = openBreast(state);
      if (!open) return unchanged(state);
      const entry = snapshotEntry(open);
      const next = stopBreast(state, open.id, now);
      return {
        state: next,
        undo: { kind: "replace", entry },
        openLogger: null,
        dose: null,
      };
    }
    case "pause-feed": {
      const open = openBreast(state);
      if (!open) return unchanged(state);
      const entry = snapshotEntry(open);
      const next = pauseBreast(state, open.id, now);
      if (next === state) return unchanged(state);
      return {
        state: next,
        undo: { kind: "replace", entry },
        openLogger: null,
        dose: null,
      };
    }
    case "diaper": {
      const next = createInstant(
        state,
        {
          kind: "diaper",
          condition: action.condition,
          at: now.toISOString(),
          note: "",
        },
        now,
      );
      const id = newEntryId(state, next);
      if (!id) return unchanged(state);
      return {
        state: next,
        undo: { kind: "delete", id },
        openLogger: null,
        dose: null,
      };
    }
    case "medicine": {
      const prior = latestMedicineAtOrBefore(state, now);
      if (!prior) {
        return unchanged(state, "medicine");
      }
      const next = createInstant(
        state,
        {
          kind: "medicine",
          name: prior.name,
          amount: prior.amount,
          unit: prior.unit,
          at: now.toISOString(),
          note: "",
        },
        now,
      );
      const id = newEntryId(state, next);
      if (!id) return unchanged(state);
      return {
        state: next,
        undo: { kind: "delete", id },
        openLogger: null,
        dose: { name: prior.name, amount: prior.amount, unit: prior.unit },
      };
    }
    default:
      return unchanged(state);
  }
}
