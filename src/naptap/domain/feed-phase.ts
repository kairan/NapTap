import type { BreastEntry, Side } from "./types.ts";

/**
 * Where a feed is, derived from its runs: a side running, paused between sides (every run closed,
 * the feed still open, from pauseBreast), or ended. `since` is the start of what the clock on Hoje
 * measures: the running side, or the pause.
 */
export type FeedPhase =
  | { phase: "running"; side: Side; since: string }
  | { phase: "paused"; since: string }
  | { phase: "ended"; endedAt: string };

export type OpenFeedPhase = Exclude<FeedPhase, { phase: "ended" }>;

export function feedPhase(entry: BreastEntry): FeedPhase {
  if (entry.endedAt !== null) return { phase: "ended", endedAt: entry.endedAt };
  // A run that starts ahead of the clock (an inbox entry) is still the running side.
  const open = entry.runs.find((run) => run.endedAt === null);
  if (open) return { phase: "running", side: open.side, since: open.startedAt };
  let since = entry.startedAt;
  for (const run of entry.runs) {
    if (run.endedAt !== null && Date.parse(run.endedAt) > Date.parse(since)) since = run.endedAt;
  }
  return { phase: "paused", since };
}
