import { sleepKindOf } from "./log/sleep.ts";
import { routineFor, type RoutineAdjustment } from "./routine.ts";
import { startOfDay } from "./time.ts";
import type { LogEntry } from "./types.ts";

/**
 * Entrada sono noturno: when tonight's night sleep is due to start, as a window.
 * - `window`: from when the baby last woke from a nap today, plus the wake window for the baby's
 *   age. While a nap runs it is counted as ending now (`napRunning`), so the window moves as the
 *   nap goes on. `past` once the window has gone by and no night has started.
 * - `started`: a night sleep has started since the baby woke from the last nap.
 * - `no-nap`: no nap today, so there is nothing to count from.
 * - `needs-birth-date`: no routine without the baby's age.
 */
export type Bedtime =
  | { kind: "window"; startMs: number; endMs: number; napRunning: boolean; past: boolean }
  | { kind: "started" }
  | { kind: "no-nap" }
  | { kind: "needs-birth-date" };

// A nap or the night is what the sleep's page shows pressed and its row is titled (`sleepKindOf`):
// the parent's pick, or the start hour until they pick, as in Soneca total.
export function bedtime(
  entries: readonly LogEntry[],
  birthDate: string | null,
  adjustments: readonly RoutineAdjustment[],
  now: Date,
): Bedtime {
  const routine = routineFor(birthDate, adjustments, now);
  if (routine === null) return { kind: "needs-birth-date" };

  const dayStartMs = startOfDay(now).getTime();
  const nowMs = now.getTime();
  // The latest wake from a nap, not the latest nap to start: two saved naps may overlap, and the
  // one that started later can end first. A nap that began before midnight counts once it ends
  // today, as its part of the day counts in Soneca total. A running nap means the baby is asleep
  // now, so it wins over a finished one whose stored end is still ahead of this clock.
  let anchorMs: number | null = null;
  let napRunning = false;
  for (const entry of entries) {
    if (entry.kind !== "sleep" || sleepKindOf(entry) !== "nap") continue;
    if (Date.parse(entry.startedAt) > nowMs) continue;
    if (entry.endedAt === null) {
      napRunning = true;
      continue;
    }
    const endMs = Date.parse(entry.endedAt);
    if (endMs < dayStartMs || (anchorMs !== null && endMs <= anchorMs)) continue;
    anchorMs = endMs;
  }
  if (napRunning) anchorMs = nowMs;
  if (anchorMs === null) return { kind: "no-nap" };

  for (const entry of entries) {
    if (entry.kind !== "sleep" || sleepKindOf(entry) !== "night") continue;
    const startMs = Date.parse(entry.startedAt);
    if (startMs >= anchorMs && startMs <= nowMs) return { kind: "started" };
  }

  const wake = routine.values.wakeWindow;
  const endMs = anchorMs + wake.max * 60_000;
  return {
    kind: "window",
    startMs: anchorMs + wake.min * 60_000,
    endMs,
    napRunning,
    past: nowMs > endMs,
  };
}
