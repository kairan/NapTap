import { sleepActiveMs } from "./log.ts";
import type { BreastEntry, DaybookEntry, SleepEntry } from "./types.ts";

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
      since: string;
      elapsedMs: number;
      side: "left" | "right" | null;
      paused: boolean;
      // Start of a sleep that is still open under this feed, so the wake control stays reachable.
      sleepingSince: string | null;
      sinceLastFeedMs: number | null;
    };

function sinceLastFeedMs(
  entries: readonly DaybookEntry[],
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

function openBreastEntry(
  entries: readonly DaybookEntry[],
  nowMs: number,
): BreastEntry | null {
  let chosen: BreastEntry | null = null;
  let chosenStartMs = -1;
  for (const entry of entries) {
    if (entry.kind !== "breast") continue;
    if (entry.endedAt !== null) continue;
    const startedMs = Date.parse(entry.startedAt);
    if (startedMs > nowMs) continue;
    if (startedMs > chosenStartMs) {
      chosenStartMs = startedMs;
      chosen = entry;
    }
  }
  return chosen;
}

function openSleepEntry(
  entries: readonly DaybookEntry[],
  nowMs: number,
): SleepEntry | null {
  let chosen: SleepEntry | null = null;
  let chosenStartMs = -1;
  for (const entry of entries) {
    if (entry.kind !== "sleep") continue;
    if (entry.endedAt !== null) continue;
    const startedMs = Date.parse(entry.startedAt);
    if (startedMs > nowMs) continue;
    if (startedMs > chosenStartMs) {
      chosenStartMs = startedMs;
      chosen = entry;
    }
  }
  return chosen;
}

function mostRecentCompletedSleepEndedAt(
  entries: readonly DaybookEntry[],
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

// `since` is the start of whatever `elapsedMs` measures: the running side, or the pause.
function feedingState(
  entry: BreastEntry,
  nowMs: number,
  feedMs: number | null,
  sleepingSince: string | null,
): Extract<NowState, { kind: "feeding" }> {
  const openRun = entry.runs.find((run) => {
    if (run.endedAt !== null) return false;
    return Date.parse(run.startedAt) <= nowMs;
  });

  if (openRun) {
    const runStartMs = Date.parse(openRun.startedAt);
    return {
      kind: "feeding",
      since: openRun.startedAt,
      elapsedMs: Math.max(0, nowMs - runStartMs),
      side: openRun.side,
      paused: false,
      sleepingSince,
      sinceLastFeedMs: feedMs,
    };
  }

  let latestRunEndMs = -1;
  let latestRunEndAt: string | null = null;
  for (const run of entry.runs) {
    if (run.endedAt === null) continue;
    const endedMs = Date.parse(run.endedAt);
    if (endedMs > nowMs) continue;
    if (endedMs > latestRunEndMs) {
      latestRunEndMs = endedMs;
      latestRunEndAt = run.endedAt;
    }
  }

  const sessionStartMs = Date.parse(entry.startedAt);
  const elapsedMs =
    latestRunEndMs >= 0
      ? Math.max(0, nowMs - latestRunEndMs)
      : Math.max(0, nowMs - sessionStartMs);

  return {
    kind: "feeding",
    since: latestRunEndAt ?? entry.startedAt,
    elapsedMs,
    side: null,
    paused: true,
    sleepingSince,
    sinceLastFeedMs: feedMs,
  };
}

export function nowState(
  entries: readonly DaybookEntry[],
  now: Date,
): NowState {
  const nowMs = now.getTime();
  const lastFeedMs = sinceLastFeedMs(entries, nowMs);

  const breast = openBreastEntry(entries, nowMs);
  const sleep = openSleepEntry(entries, nowMs);
  if (breast) {
    return feedingState(breast, nowMs, lastFeedMs, sleep?.startedAt ?? null);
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
  return state.kind === "sleeping" || (state.kind === "feeding" && Boolean(state.sleepingSince));
}
