import { isStorableAmount } from "./amount.ts";
import { isStoredName, isStoredNote } from "./log/shared.ts";
import type { BreastEntry, LogEntry } from "./types.ts";

/**
 * What every stored entry holds, whoever wrote it: the phone's changes, the log read back from
 * storage, and the assistant inbox. Storage drops an entry that breaks one; the inbox refuses it
 * with this message. A property test (entry-rules.test.ts) holds the changes in domain/log to it.
 *
 * Two shapes the app writes are valid here on purpose: a paused feed (open, every run closed,
 * from pauseBreast) and a trailing pause (a finished feed that ends after its last run). The inbox
 * refuses both as its own policy, as it refuses a sleep's pause: a pause is made on the phone.
 */
export function entryProblem(entry: LogEntry): string | null {
  if (!isStoredNote(entry.note)) return "note has spaces around it or is longer than 3000 characters";
  switch (entry.kind) {
    case "sleep": {
      const span = spanProblem(entry.startedAt, entry.endedAt, "");
      if (span) return span;
      const pausedMs = entry.pausedMs ?? 0;
      if (!Number.isFinite(pausedMs) || pausedMs < 0) return "pausedMs must be zero or more";
      if (entry.endedAt !== null && pausedMs > Date.parse(entry.endedAt) - Date.parse(entry.startedAt)) {
        return "pausedMs is longer than the sleep";
      }
      return null;
    }
    case "breast":
      return spanProblem(entry.startedAt, entry.endedAt, "") ?? runsProblem(entry);
    case "custom":
      if (entry.amount && !isStorableAmount(entry.amount.value)) return "amount is not one the log holds";
      return entry.mode === "timer" ? spanProblem(entry.startedAt, entry.endedAt, "") : null;
    case "medicine":
      if (!isStoredName(entry.name)) return "name is empty, has spaces around it or is longer than 80 characters";
      return isStorableAmount(entry.amount) ? null : "amount is not one the log holds";
    case "diaper":
      return null;
    case "health":
      return isStoredName(entry.title)
        ? null
        : "title is empty, has spaces around it or is longer than 80 characters";
  }
}

function spanProblem(startedAt: string, endedAt: string | null, what: string): string | null {
  if (endedAt !== null && Date.parse(endedAt) < Date.parse(startedAt)) {
    return `${what}endedAt is before startedAt`;
  }
  return null;
}

function runsProblem(entry: BreastEntry): string | null {
  if (entry.runs.length === 0) return "a breastfeeding entry needs at least one side run";
  const sessionStartMs = Date.parse(entry.startedAt);
  const sessionEndMs = entry.endedAt === null ? null : Date.parse(entry.endedAt);
  let previousEndMs: number | null = null;
  let previousOpen = false;
  for (const run of entry.runs) {
    const span = spanProblem(run.startedAt, run.endedAt, "a run's ");
    if (span) return span;
    if (previousOpen) return "only the last run may be open";
    const startMs = Date.parse(run.startedAt);
    const endMs = run.endedAt === null ? null : Date.parse(run.endedAt);
    if (startMs < sessionStartMs) return "a run starts before the session";
    if (previousEndMs !== null && startMs < previousEndMs) return "runs must be in order";
    if (sessionEndMs !== null && endMs === null) return "a finished session has an open run";
    if (sessionEndMs !== null && endMs !== null && endMs > sessionEndMs) return "a run ends after the session";
    previousOpen = endMs === null;
    previousEndMs = endMs ?? previousEndMs;
  }
  return null;
}
