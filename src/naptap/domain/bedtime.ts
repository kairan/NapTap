import { routineFor, type RoutineAdjustment } from "./routine.ts";
import { startOfDay } from "./time.ts";
import type { LogEntry } from "./types.ts";

/**
 * Entrada sono noturno: when tonight's night sleep is due to start, as a window.
 * - `window`: from the end of today's last nap, plus the wake window for the baby's age. While a
 *   nap runs it is counted as ending now (`napRunning`), so the window moves as the nap goes on.
 * - `started`: a sleep marked as the night has started today after the last nap.
 * - `no-nap`: no nap marked today, so there is nothing to count from.
 * - `needs-birth-date`: no routine without the baby's age.
 */
export type Bedtime =
  | { kind: "window"; startMs: number; endMs: number; napRunning: boolean }
  | { kind: "started" }
  | { kind: "no-nap" }
  | { kind: "needs-birth-date" };

// Naps and the night are what the parent marked (`sleepKind`), never the start hour: the window is
// what decides whether to wake a baby from a late nap, and an hour's guess must not move it.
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
  let anchorMs: number | null = null;
  let anchorStartMs = -Infinity;
  let napRunning = false;
  for (const entry of entries) {
    if (entry.kind !== "sleep" || entry.sleepKind !== "nap") continue;
    const startMs = Date.parse(entry.startedAt);
    if (startMs < dayStartMs || startMs > nowMs || startMs < anchorStartMs) continue;
    anchorStartMs = startMs;
    napRunning = entry.endedAt === null;
    anchorMs = entry.endedAt === null ? nowMs : Date.parse(entry.endedAt);
  }
  if (anchorMs === null) return { kind: "no-nap" };

  for (const entry of entries) {
    if (entry.kind !== "sleep" || entry.sleepKind !== "night") continue;
    const startMs = Date.parse(entry.startedAt);
    if (startMs > anchorStartMs && startMs <= nowMs) return { kind: "started" };
  }

  const wake = routine.values.wakeWindow;
  return {
    kind: "window",
    startMs: anchorMs + wake.min * 60_000,
    endMs: anchorMs + wake.max * 60_000,
    napRunning,
  };
}
