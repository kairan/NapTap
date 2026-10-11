import { wakeWindowMs } from "@/lib/clock";
import { nowState } from "./now-state.ts";
import type { DaybookEntry } from "./types.ts";

export type WakeWindowHint =
  | { kind: "yield" }
  | { kind: "needs-birth-date" }
  | {
      kind: "hint";
      elapsedMs: number;
      bandMinMs: number;
      bandMaxMs: number;
      place: "before" | "inside" | "after";
    };

const FIFTEEN_MIN_MS = 15 * 60 * 1000;

export function wakeWindowHint(
  entries: readonly DaybookEntry[],
  birthDate: string | null,
  now: Date,
): WakeWindowHint {
  const state = nowState(entries, now);

  if (state.kind === "sleeping" || state.kind === "feeding") {
    return { kind: "yield" };
  }

  if (birthDate === null || birthDate === "") {
    return { kind: "needs-birth-date" };
  }

  if (state.kind === "neutral") {
    return { kind: "yield" };
  }

  const elapsedMs = state.elapsedMs;
  const center = wakeWindowMs(birthDate, now);
  const bandMinMs = Math.max(0, center - FIFTEEN_MIN_MS);
  const bandMaxMs = center + FIFTEEN_MIN_MS;

  let place: "before" | "inside" | "after";
  if (elapsedMs < bandMinMs) {
    place = "before";
  } else if (elapsedMs > bandMaxMs) {
    place = "after";
  } else {
    place = "inside";
  }

  return { kind: "hint", elapsedMs, bandMinMs, bandMaxMs, place };
}
