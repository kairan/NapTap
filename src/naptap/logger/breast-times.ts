import { breastTimesProblem, canStartBreastAt, pauseDurationMs, planBreast, sideTotals, type BreastTimes } from "@/naptap/domain/log/breast.ts";
import { fromDatetimeLocal, keepStoredInstant, toDatetimeLocal } from "@/naptap/domain/time.ts";
import type { MessageKey } from "@/naptap/i18n.ts";
import { feedPhase } from "@/naptap/domain/feed-phase.ts";
import type { BreastEntry } from "@/naptap/domain/types.ts";

/** What the parent has typed so far on a feed's edit page; null means left as stored. */
export type BreastEdits = {
  startedAtLocal: string;
  leftEdit: number | null;
  rightEdit: number | null;
  pauseEdit: number | null;
  /** The end as typed, held as the pause that fills the gap. */
  endEditLocal: string | null;
};

/**
 * What a feed's edit page shows and saves, from the entry and the edits. A finished feed is
 * edited as its times: the start, each side and the pause; the end follows. An open one keeps
 * ticking, so only its start, its pause (once paused) and its note change.
 */
export function breastEditView(entry: BreastEntry, edits: BreastEdits, now: number) {
  const nowDate = new Date(now);
  const phase = feedPhase(entry);
  const side = phase.phase === "running" ? phase.side : null;
  const finished = phase.phase === "ended";
  const totals = sideTotals(entry, nowDate);
  const storedPauseMs = pauseDurationMs(entry, nowDate);
  const startedAt = keepStoredInstant(edits.startedAtLocal, entry.startedAt);
  // The open feed ends no later than now: start, the time on the breast, then the pause.
  const maxPauseMs = finished
    ? undefined
    : Math.max(0, now - Date.parse(startedAt) - totals.left - totals.right);
  const leftMs = finished ? (edits.leftEdit ?? totals.left) : totals.left;
  const rightMs = finished ? (edits.rightEdit ?? totals.right) : totals.right;
  // What the end would be if it were not typed: the stored one, or the one the start, the sides
  // and the pause give. The chip shows it, so a typed end is read against it, not the stored one.
  const followedPauseMs =
    maxPauseMs === undefined
      ? (edits.pauseEdit ?? storedPauseMs)
      : Math.min(edits.pauseEdit ?? storedPauseMs, maxPauseMs);
  const followedChanged =
    startedAt !== entry.startedAt ||
    leftMs !== totals.left ||
    rightMs !== totals.right ||
    followedPauseMs !== storedPauseMs;
  const followedEnd =
    finished && followedChanged && !Number.isNaN(Date.parse(startedAt)) && followedPauseMs >= 0
      ? planBreast(
          { startedAt, leftMs, rightMs, pauseMs: followedPauseMs },
          entry.runs.map((run) => run.side),
          { startedAt: entry.startedAt, runs: entry.runs, totals },
        ).endedAt
      : entry.endedAt;
  // A typed end of a finished feed is the pause that makes the feed end there: what the end
  // leaves after the start and the two sides. Before the sides fit, it is negative and refused.
  const typedEnd =
    finished && edits.endEditLocal !== null && followedEnd !== null
      ? keepStoredInstant(edits.endEditLocal, followedEnd)
      : null;
  const typedPauseMs =
    typedEnd !== null ? Date.parse(typedEnd) - Date.parse(startedAt) - leftMs - rightMs : null;
  const pauseMs = typedPauseMs ?? followedPauseMs;
  const times: BreastTimes = { startedAt, leftMs, rightMs, pauseMs };
  return {
    phase,
    side,
    running: phase.phase === "running",
    finished,
    totals,
    startedAt,
    maxPauseMs,
    leftMs,
    rightMs,
    pauseMs,
    typedPauseMs,
    times,
    timesChanged:
      startedAt !== entry.startedAt ||
      leftMs !== totals.left ||
      rightMs !== totals.right ||
      pauseMs !== storedPauseMs,
    endLocal:
      edits.endEditLocal ?? (followedEnd ? toDatetimeLocal(new Date(followedEnd)) : ""),
    // Said as soon as the end is typed: the pause row can only draw 0 s for a negative pause.
    endTooEarly: finished && pauseMs < 0,
  };
}

export type BreastEditView = ReturnType<typeof breastEditView>;

/**
 * How Guardar goes: a finished feed whose times changed is rewritten; anything else saves the
 * start, the pause and the note. `now` is the shown second, `clock` the real one: an end that
 * is past already must not be refused.
 */
export function planBreastEditSave(
  entry: BreastEntry,
  view: BreastEditView,
  now: number,
  clock: Date,
): { problem: MessageKey } | { how: "rewrite" | "timed" } {
  if (view.finished && view.timesChanged) {
    if (view.endTooEarly) return { problem: "form.breastEndEarly" };
    const refused = breastTimesProblem(view.times, clock);
    if (refused) return { problem: refused };
    return { how: "rewrite" };
  }
  if (view.startedAt !== entry.startedAt) {
    if (Date.parse(view.startedAt) > now) return { problem: "form.timeFuture" };
    if (!canStartBreastAt(entry, view.startedAt, new Date(now))) {
      return { problem: "form.breastStart" };
    }
  }
  return { how: "timed" };
}

/**
 * The start of a feed typed in after the fact. Until the parent picks one, the feed ends now:
 * the start follows the lengths. Null if the typed start cannot be read.
 */
export function newBreastStartedAt(
  startLocal: string | null,
  lengthMs: number,
  nowMs: number,
): string | null {
  if (startLocal === null) return new Date(nowMs - lengthMs).toISOString();
  return fromDatetimeLocal(startLocal)?.toISOString() ?? null;
}
