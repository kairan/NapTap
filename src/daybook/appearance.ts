import type { DaybookEntry, SkyTheme } from "./types.ts";

export type SkyAppearance = "dawn" | "day" | "dusk" | "night";

// Local clock hours where each sky starts. Night runs 21:00 to 05:59.
const DAWN_HOUR = 6;
const DAY_HOUR = 9;
const DUSK_HOUR = 17;
const NIGHT_HOUR = 21;

export function skyPhase(now: Date): SkyAppearance {
  const hour = now.getHours();
  if (hour >= NIGHT_HOUR || hour < DAWN_HOUR) return "night";
  if (hour < DAY_HOUR) return "dawn";
  if (hour < DUSK_HOUR) return "day";
  return "dusk";
}

// A chosen theme pins the sky. On "auto", an open sleep dims to night and
// otherwise the sky follows the clock.
export function skyAppearance(
  entries: readonly DaybookEntry[],
  now: Date,
  theme: SkyTheme = "auto",
): SkyAppearance {
  if (theme !== "auto") return theme;
  const hasOpenSleep = entries.some(
    (entry) => entry.kind === "sleep" && entry.endedAt === null,
  );
  return hasOpenSleep ? "night" : skyPhase(now);
}
