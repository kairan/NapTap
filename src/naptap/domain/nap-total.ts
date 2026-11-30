import { clipSleepBlock } from "./journal-layout.ts";
import { sleepKindOf } from "./log/sleep.ts";
import { routineFor, type RoutineAdjustment } from "./routine.ts";
import type { LogEntry } from "./types.ts";

/**
 * Soneca total: the naps on `day` and how long they lasted. A nap is what the sleep's page shows
 * pressed and its row is titled (`sleepKindOf`): the parent's pick, or, until they pick, the start
 * hour, which the page shows as the pick. Only an explicit `sleepKind` would leave out most naps:
 * Dormir agora stores none, and a parent who sees Sesta pressed has no reason to tap it. Each nap
 * counts the part of it on the day, less its share of pause, and a running one counts up to now,
 * as Dia draws it.
 */
export function napTotal(
  entries: readonly LogEntry[],
  day: Date,
  now: Date,
): { count: number; ms: number } {
  let count = 0;
  let ms = 0;
  for (const entry of entries) {
    if (entry.kind !== "sleep" || sleepKindOf(entry) !== "nap") continue;
    const clipped = clipSleepBlock(entry, day, now);
    if (!clipped) continue;
    count += 1;
    ms += clipped.durationMs;
  }
  return { count, ms };
}

/**
 * Soneca total against the nap time for the baby's age in Rotina (the reference, or the parent's
 * own figures): under, inside or over the range, and what is left before its top (`leftMs`, the
 * "sobra" of the parent's sheet). Null without a birth date, and from 13 months, where the
 * reference gives no nap time.
 */
export type NapAllowance = {
  minMs: number;
  maxMs: number;
  place: "under" | "inside" | "over";
  leftMs: number;
};

export function napAllowance(
  totalMs: number,
  birthDate: string | null,
  adjustments: readonly RoutineAdjustment[],
  now: Date,
): NapAllowance | null {
  const span = routineFor(birthDate, adjustments, now)?.values.napTotal ?? null;
  if (span === null) return null;
  const minMs = span.min * 60_000;
  const maxMs = span.max * 60_000;
  const place = totalMs < minMs ? "under" : totalMs > maxMs ? "over" : "inside";
  return { minMs, maxMs, place, leftMs: Math.max(0, maxMs - totalMs) };
}
