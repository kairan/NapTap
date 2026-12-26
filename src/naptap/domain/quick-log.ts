import { openBreast, pauseBreast, startSide, stopBreast } from "./log/breast.ts";
import { createCustomEntry, runningTimer, startCustomTimer, stopCustomTimer } from "./log/custom.ts";
import { createInstant } from "./log/instant.ts";
import { kindOfNewSleep } from "./day-plan.ts";
import { openSleep, startSleep, stopSleep } from "./log/sleep.ts";
import { entryStartMs } from "./entry-span.ts";
import { unchanged, type Change } from "./change.ts";
import type { DiaperCondition, LogState, HealthEntry, MedicineEntry, Side } from "./types.ts";

export type QuickAction =
  | { type: "start-sleep" }
  | { type: "stop-sleep" }
  | { type: "start-side"; side: Side }
  | { type: "end-feed" }
  | { type: "pause-feed" }
  | { type: "start-custom"; typeId: string }
  | { type: "stop-custom"; typeId: string }
  | { type: "diaper"; condition: DiaperCondition }
  | { type: "medicine" }
  | { type: "health" }
  | { type: "custom-instant"; typeId: string };

export type QuickLogResult = {
  change: Change;
  openLogger: "medicine" | "health" | null;
};

function result(
  change: Change,
  openLogger: QuickLogResult["openLogger"] = null,
): QuickLogResult {
  return { change, openLogger };
}

export function latestMedicineAtOrBefore(
  state: LogState,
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

export function latestHealthAtOrBefore(
  state: LogState,
  now: Date,
): HealthEntry | null {
  const nowMs = now.getTime();
  let latest: HealthEntry | null = null;
  let latestMs = -Infinity;
  for (const entry of state.entries) {
    if (entry.kind !== "health") continue;
    const atMs = Date.parse(entry.at);
    if (Number.isNaN(atMs) || atMs > nowMs) continue;
    if (atMs >= latestMs) {
      latestMs = atMs;
      latest = entry;
    }
  }
  return latest;
}

/**
 * Whether this type has an entry at or before now, of either shape: a type whose timer was turned
 * off keeps its old timers, and they count as earlier entries as much as instants do.
 */
export function hasCustomEntryAtOrBefore(state: LogState, typeId: string, now: Date): boolean {
  const nowMs = now.getTime();
  return state.entries.some((entry) => {
    if (entry.kind !== "custom" || entry.typeId !== typeId) return false;
    const atMs = entryStartMs(entry);
    return !Number.isNaN(atMs) && atMs <= nowMs;
  });
}

export function quickLog(
  state: LogState,
  action: QuickAction,
  now: Date,
): QuickLogResult {
  switch (action.type) {
    case "start-sleep": {
      if (openSleep(state)) return result(unchanged);
      return result(startSleep(state, now, kindOfNewSleep(state, now)));
    }
    case "stop-sleep": {
      const open = openSleep(state);
      if (!open) return result(unchanged);
      return result(stopSleep(state, open.id, now));
    }
    case "start-side":
      return result(startSide(state, action.side, now));
    case "end-feed": {
      const open = openBreast(state);
      if (!open) return result(unchanged);
      return result(stopBreast(state, open.id, now));
    }
    case "pause-feed": {
      const open = openBreast(state);
      if (!open) return result(unchanged);
      return result(pauseBreast(state, open.id, now));
    }
    case "start-custom":
      return result(startCustomTimer(state, action.typeId, now));
    case "stop-custom": {
      const open = runningTimer(state, action.typeId);
      if (!open) return result(unchanged);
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
        return result(unchanged, "medicine");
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
    case "custom-instant": {
      // With no earlier one there is nothing to repeat; the screen opens the form instead.
      if (!hasCustomEntryAtOrBefore(state, action.typeId, now)) return result(unchanged);
      return result(
        createCustomEntry(state, { typeId: action.typeId, at: now.toISOString(), note: "" }, now),
      );
    }
    case "health": {
      const prior = latestHealthAtOrBefore(state, now);
      if (!prior) {
        return result(unchanged, "health");
      }
      return result(
        createInstant(
          state,
          { kind: "health", title: prior.title, at: now.toISOString(), note: "" },
          now,
        ),
      );
    }
  }
}
