import { openEntry } from "./log/open-entry.ts";
import { sleepActiveMs } from "./log/sleep.ts";
import { feedPhase, type OpenFeedPhase } from "./feed-phase.ts";
import type { LogEntry } from "./types.ts";

export type NowState =
  | { kind: "neutral"; sinceLastFeedMs: number | null }
  | {
      kind: "awake";
      since: string;
      elapsedMs: number;
      sinceLastFeedMs: number | null;
    }
  | {
      kind: "sleeping";
      since: string;
      elapsedMs: number;
      sinceLastFeedMs: number | null;
    }
  | {
      kind: "feeding";
      feed: OpenFeedPhase;
      /** Since `feed.since`: the running side, or the pause. */
      elapsedMs: number;
      /** A sleep still open under this feed, so the wake control stays reachable. */
      sleepId: string | null;
      sinceLastFeedMs: number | null;
    };

function sinceLastFeedMs(
  entries: readonly LogEntry[],
  nowMs: number,
): number | null {
  let latestEndedMs: number | null = null;
  for (const entry of entries) {
    if (entry.kind !== "breast") continue;
    if (entry.endedAt === null) continue;
    const endedMs = Date.parse(entry.endedAt);
    if (endedMs > nowMs) continue;
    if (latestEndedMs === null || endedMs > latestEndedMs) {
      latestEndedMs = endedMs;
    }
  }
  if (latestEndedMs === null) return null;
  return Math.max(0, nowMs - latestEndedMs);
}

function mostRecentCompletedSleepEndedAt(
  entries: readonly LogEntry[],
  nowMs: number,
): string | null {
  let bestEndedMs = -1;
  let bestEndedAt: string | null = null;
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    if (entry.endedAt === null) continue;
    const endedMs = Date.parse(entry.endedAt);
    if (endedMs > nowMs) continue;
    if (endedMs > bestEndedMs) {
      bestEndedMs = endedMs;
      bestEndedAt = entry.endedAt;
    }
  }
  return bestEndedAt;
}

export function nowState(
  entries: readonly LogEntry[],
  now: Date,
): NowState {
  const nowMs = now.getTime();
  const lastFeedMs = sinceLastFeedMs(entries, nowMs);

  const breast = openEntry(entries, "breast");
  const sleep = openEntry(entries, "sleep");
  if (breast) {
    const feed = feedPhase(breast);
    if (feed.phase !== "ended") {
      return {
        kind: "feeding",
        feed,
        elapsedMs: Math.max(0, nowMs - Date.parse(feed.since)),
        sleepId: sleep?.id ?? null,
        sinceLastFeedMs: lastFeedMs,
      };
    }
  }

  if (sleep) {
    return {
      kind: "sleeping",
      since: sleep.startedAt,
      elapsedMs: sleepActiveMs(sleep, now),
      sinceLastFeedMs: lastFeedMs,
    };
  }

  const awakeSince = mostRecentCompletedSleepEndedAt(entries, nowMs);
  if (awakeSince !== null) {
    const endedMs = Date.parse(awakeSince);
    return {
      kind: "awake",
      since: awakeSince,
      elapsedMs: Math.max(0, nowMs - endedMs),
      sinceLastFeedMs: lastFeedMs,
    };
  }

  return { kind: "neutral", sinceLastFeedMs: lastFeedMs };
}

/** Asleep, including a sleep still open under a feed: the wake control is then what the orb offers. */
export function isAsleep(state: NowState): boolean {
  return state.kind === "sleeping" || (state.kind === "feeding" && state.sleepId !== null);
}
