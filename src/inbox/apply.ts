import type { DaybookEntry, DaybookState } from "@/daybook/domain/types.ts";
import { CLOCK_SKEW_MS } from "./limits.ts";
import { parseProposedEntry } from "./parse.ts";

// How the phone applies a proposed entry (ADR 0002, sections 4 and 5). The inbox only
// adds: it never edits, stops or deletes a row that is already in the log.

/** Why a proposed entry did not land. Each is terminal: the id is acked as skipped. */
export type SkipReason =
  | "in-log"
  | "overlap"
  | "open-sleep"
  | "open-breast"
  | "open-timer"
  | "unknown-type"
  | "invalid";

export type Decision =
  | { kind: "apply"; entry: DaybookEntry }
  | { kind: "skip"; reason: SkipReason }
  // Further ahead than the clock skew allows: left pending, so a wrong clock can catch up.
  | { kind: "wait" };

/** Two instants of one kind this close, with the same distinguishing field, are one. */
export const INSTANT_MATCH_MS = 2 * 60 * 1000;

function instantsOf(entry: DaybookEntry): string[] {
  switch (entry.kind) {
    case "sleep":
      return entry.endedAt ? [entry.startedAt, entry.endedAt] : [entry.startedAt];
    case "breast":
      return [
        entry.startedAt,
        ...(entry.endedAt ? [entry.endedAt] : []),
        ...entry.runs.flatMap((run) => (run.endedAt ? [run.startedAt, run.endedAt] : [run.startedAt])),
      ];
    case "custom":
      return entry.mode === "timer"
        ? entry.endedAt
          ? [entry.startedAt, entry.endedAt]
          : [entry.startedAt]
        : [entry.at];
    default:
      return [entry.at];
  }
}

type TimerLike = { startedAt: string; endedAt: string | null };

function isTimer(entry: DaybookEntry): entry is DaybookEntry & TimerLike {
  return (
    entry.kind === "sleep" ||
    entry.kind === "breast" ||
    (entry.kind === "custom" && entry.mode === "timer")
  );
}

/** Timers of the same kind compete: sleep with sleep, breast with breast, a custom type with itself. */
function sameTimerKind(left: DaybookEntry, right: DaybookEntry): boolean {
  if (!isTimer(left) || !isTimer(right) || left.kind !== right.kind) return false;
  return left.kind !== "custom" || (right.kind === "custom" && left.typeId === right.typeId);
}

function openReason(entry: DaybookEntry): SkipReason {
  if (entry.kind === "sleep") return "open-sleep";
  if (entry.kind === "breast") return "open-breast";
  return "open-timer";
}

/** The field that tells two instants of one kind apart, or null when kind alone does. */
function distinguishing(entry: DaybookEntry): string | null {
  switch (entry.kind) {
    case "diaper":
      return entry.condition;
    case "medicine":
      return entry.name.trim().toLowerCase();
    case "health":
      return entry.title.trim().toLowerCase();
    case "custom":
      return entry.mode === "instant" ? entry.typeId : null;
    default:
      return null;
  }
}

function sameInstantKind(left: DaybookEntry, right: DaybookEntry): boolean {
  if (isTimer(left) || isTimer(right) || left.kind !== right.kind) return false;
  return distinguishing(left) === distinguishing(right);
}

function instantMs(entry: DaybookEntry): number {
  return Date.parse(instantsOf(entry)[0]);
}

function decideTimer(state: DaybookState, entry: DaybookEntry & TimerLike, nowMs: number): Decision | null {
  const rivals = state.entries.filter(
    (other): other is DaybookEntry & TimerLike => sameTimerKind(entry, other),
  );
  // An open one runs to now, so it overlaps whatever is proposed. We do not close it.
  if (rivals.some((other) => other.endedAt === null)) {
    return { kind: "skip", reason: openReason(entry) };
  }
  const start = Date.parse(entry.startedAt);
  const end = entry.endedAt ? Date.parse(entry.endedAt) : Math.max(nowMs, start);
  const overlaps = rivals.some(
    (other) => start < Date.parse(other.endedAt as string) && Date.parse(other.startedAt) < end,
  );
  return overlaps ? { kind: "skip", reason: "overlap" } : null;
}

/**
 * What to do with a proposed entry on this log at `nowMs` (the phone's clock). The entry
 * goes through the inbox parser again, so a row that could not have been posted is not applied.
 */
export function decideProposed(state: DaybookState, proposed: unknown, nowMs: number): Decision {
  const id = typeof proposed === "object" && proposed !== null ? (proposed as { id?: unknown }).id : null;
  if (typeof id === "string" && state.entries.some((entry) => entry.id === id)) {
    return { kind: "skip", reason: "in-log" };
  }
  // The skew budget is checked below, as "wait", not here as an error.
  const parsed = parseProposedEntry(proposed, Number.POSITIVE_INFINITY);
  if (!parsed.ok) return { kind: "skip", reason: "invalid" };
  const entry = parsed.entry;

  if (instantsOf(entry).some((iso) => Date.parse(iso) > nowMs + CLOCK_SKEW_MS)) {
    return { kind: "wait" };
  }

  if (entry.kind === "custom") {
    const type = state.eventTypes.find((item) => item.id === entry.typeId);
    // The inbox never invents an event type, and a type of the other mode would be
    // dropped by the parser on the next load.
    if (!type || type.timed !== (entry.mode === "timer")) {
      return { kind: "skip", reason: "unknown-type" };
    }
  }

  if (isTimer(entry)) {
    const skipped = decideTimer(state, entry, nowMs);
    return skipped ?? { kind: "apply", entry };
  }
  const at = instantMs(entry);
  const duplicate = state.entries.some(
    (other) =>
      sameInstantKind(entry, other) && Math.abs(instantMs(other) - at) <= INSTANT_MATCH_MS,
  );
  return duplicate ? { kind: "skip", reason: "overlap" } : { kind: "apply", entry };
}

/**
 * The recipe for `commit`: adds the proposed entry with its own id, or returns the same
 * state when it would be skipped or must wait. It never calls `newId()` or `instantAt`.
 */
export function applyProposedEntry(state: DaybookState, proposed: unknown, now: Date): DaybookState {
  const decision = decideProposed(state, proposed, now.getTime());
  if (decision.kind !== "apply") return state;
  return { ...state, entries: [...state.entries, decision.entry] };
}
