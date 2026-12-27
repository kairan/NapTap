import { fromDatetimeLocal, keepStoredInstant, toDatetimeLocal } from "@/naptap/domain/time.ts";

// Why a timer's typed times cannot be saved is the log's own rule (intervalProblem in
// domain/log/shared.ts): the form says it while the parent types, and the change refuses with it.
export { intervalProblem } from "@/naptap/domain/log/shared.ts";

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
 * stamp was left alone. A new entry with no readable stamp is now. A changed time ahead of the
 * clock is refused here, as the log would refuse it.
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
 * Where something typed in after the fact ends until the parent says: now, or, with a timer of its
 * kind running, where that one started, so the two do not overlap by default.
 */
export function pastEnd(now: number, running: { startedAt: string } | null): number {
  return running ? Math.min(now, Date.parse(running.startedAt)) : now;
}

/**
 * The defaults of a span typed in after the fact: the hour before `now`. They are kept as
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
