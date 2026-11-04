import type { BreastEntry, DaybookEntry, Side } from "./types.ts";

export function nextBreastSide(entries: readonly DaybookEntry[]): Side | null {
  let latestSession: BreastEntry | null = null;
  let latestEndedAt = "";

  for (const entry of entries) {
    if (entry.kind !== "breast" || entry.endedAt === null) continue;
    if (latestSession === null || entry.endedAt > latestEndedAt) {
      latestSession = entry;
      latestEndedAt = entry.endedAt;
    }
  }

  if (latestSession === null) return null;

  let lastRun: (typeof latestSession.runs)[number] | null = null;
  let lastRunEndedAt = "";

  for (const run of latestSession.runs) {
    if (run.endedAt === null) continue;
    if (lastRun === null || run.endedAt > lastRunEndedAt) {
      lastRun = run;
      lastRunEndedAt = run.endedAt;
    }
  }

  if (lastRun === null) return null;

  return lastRun.side === "left" ? "right" : "left";
}
