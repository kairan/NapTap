import {
  createInstant,
  openBreast,
  openSleep,
  pauseBreast,
  startCustomTimer,
  startSide,
  startSleep,
  stopBreast,
  stopCustomTimer,
  stopSleep,
} from "./log.ts";
import type { DaybookState, MedicineEntry } from "./types.ts";

export type QuickAction =
  | { type: "start-sleep" }
  | { type: "stop-sleep" }
  | { type: "start-side"; side: "left" | "right" }
  | { type: "end-feed" }
  | { type: "pause-feed" }
  | { type: "start-custom"; typeId: string }
  | { type: "stop-custom"; typeId: string }
  | { type: "diaper"; condition: "wet" | "dirty" | "both" }
  | { type: "medicine" };

export type QuickLogResult = {
  state: DaybookState;
  openLogger: "medicine" | null;
};

function result(
  state: DaybookState,
  openLogger: QuickLogResult["openLogger"] = null,
): QuickLogResult {
  return { state, openLogger };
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

export function quickLog(
  state: DaybookState,
  action: QuickAction,
  now: Date,
): QuickLogResult {
  switch (action.type) {
    case "start-sleep": {
      if (openSleep(state)) return result(state);
      return result(startSleep(state, now));
    }
    case "stop-sleep": {
      const open = openSleep(state);
      if (!open) return result(state);
      return result(stopSleep(state, open.id, now));
    }
    case "start-side":
      return result(startSide(state, action.side, now));
    case "end-feed": {
      const open = openBreast(state);
      if (!open) return result(state);
      return result(stopBreast(state, open.id, now));
    }
    case "pause-feed": {
      const open = openBreast(state);
      if (!open) return result(state);
      return result(pauseBreast(state, open.id, now));
    }
    case "start-custom":
      return result(startCustomTimer(state, action.typeId, now));
    case "stop-custom": {
      const open = state.entries.find(
        (entry) =>
          entry.kind === "custom" &&
          entry.mode === "timer" &&
          entry.typeId === action.typeId &&
          entry.endedAt === null,
      );
      if (!open) return result(state);
      return result(stopCustomTimer(state, open.id, now));
    }
    case "diaper": {
      return result(
        createInstant(
          state,
          {
            kind: "diaper",
            condition: action.condition,
            at: now.toISOString(),
            note: "",
          },
          now,
        ),
      );
    }
    case "medicine": {
      const prior = latestMedicineAtOrBefore(state, now);
      if (!prior) {
        return result(state, "medicine");
      }
      return result(
        createInstant(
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
        ),
      );
    }
    default:
      return result(state);
  }
}
