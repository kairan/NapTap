import type { DaybookEntry } from "./types.ts";

export function skyAppearance(entries: readonly DaybookEntry[]): "night" | "day" {
  const hasOpenSleep = entries.some(
    (entry) => entry.kind === "sleep" && entry.endedAt === null,
  );
  return hasOpenSleep ? "night" : "day";
}
