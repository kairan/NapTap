import type { MessageKey } from "@/naptap/i18n.ts";
import { fromDatetimeLocal, keepStoredInstant, toDatetimeLocal } from "@/naptap/domain/time.ts";

/**
 * Why an interval cannot be saved as typed, or null. The log repairs a time it cannot hold
 * (a start or end in the future, an end before the start) by keeping the old one, so the
 * form says no instead of closing as if it had saved. An unchanged time is never refused.
 */
export function intervalProblem(
  entry: { startedAt: string; endedAt: string | null },
  startedAt: string,
  endedAt: string | undefined,
  now: number,
): MessageKey | null {
  if (startedAt !== entry.startedAt && Date.parse(startedAt) > now) return "form.timeFuture";
  if (endedAt !== undefined) {
    if (endedAt !== entry.endedAt && Date.parse(endedAt) > now) return "form.timeFuture";
    if (Date.parse(endedAt) < Date.parse(startedAt)) return "form.endBeforeStart";
  }
  return null;
}

export function elapsedMs(
  entry: { endedAt: string | null },
  startedAt: string,
  endedAt: string | undefined,
  now: number,
): number {
  const end = entry.endedAt === null ? now : Date.parse(endedAt ?? entry.endedAt);
  return Math.max(0, end - Date.parse(startedAt));
}

/**
 * The time an instant form saves with: the stamp as typed, or the stored instant when the
 * stamp was left alone. A new entry with no readable stamp is now. The log would set a time
 * in the future to now, so the form says no instead.
 */
export function instantTime(
  storedAt: string | undefined,
  atLocal: string,
  now: number,
): { at: string } | { problem: "form.timeFuture" } {
  const at =
    storedAt !== undefined
      ? keepStoredInstant(atLocal, storedAt)
      : (fromDatetimeLocal(atLocal) ?? new Date(now)).toISOString();
  if (at !== storedAt && Date.parse(at) > now) return { problem: "form.timeFuture" };
  return { at };
}

/**
 * The defaults of a span typed in after the fact: the hour before now. They are kept as
 * instants: in the hour the clocks repeat, both read the same wall time, and a stamp left
 * alone is saved as the instant it stood for (keepStoredInstant).
 */
export function hourBefore(now: number) {
  const startIso = new Date(now - 60 * 60_000).toISOString();
  const endIso = new Date(now).toISOString();
  return {
    startIso,
    endIso,
    start: toDatetimeLocal(new Date(startIso)),
    end: toDatetimeLocal(new Date(endIso)),
  };
}

/**
 * The start and end typed into a new timer that already ran, or what is wrong with them.
 * A span of no length is stored but drawn nowhere (Dia and Semana skip it), so a timer that
 * must be drawn refuses it (`mayBeEmpty` false).
 */
export function typedSpan(
  typed: { start: string; end: string },
  initial: ReturnType<typeof hourBefore>,
  now: Date,
  mayBeEmpty: boolean,
): { startedAt: string; endedAt: string } | { problem: "form.timeFuture" | "form.endBeforeStart" } {
  const start = fromDatetimeLocal(typed.start) && new Date(keepStoredInstant(typed.start, initial.startIso));
  const end = fromDatetimeLocal(typed.end) && new Date(keepStoredInstant(typed.end, initial.endIso));
  if (!start || !end || start > now || end > now) return { problem: "form.timeFuture" };
  if (mayBeEmpty ? end < start : end <= start) return { problem: "form.endBeforeStart" };
  return { startedAt: start.toISOString(), endedAt: end.toISOString() };
}
