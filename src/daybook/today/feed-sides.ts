import type { BreastEntry, Side } from "@/daybook/domain/types.ts";

// The side a feed resumes on, and the other one. A running side is the one to keep; with none
// running, the last side of the open feed, else the side the next feed is suggested on.
export function feedSides(
  openFeed: BreastEntry | null,
  feedSide: Side | null,
  nextSide: Side,
): { resume: Side; other: Side } {
  const lastSide = openFeed?.runs[openFeed.runs.length - 1]?.side ?? nextSide;
  const resume = feedSide ?? lastSide;
  return { resume, other: resume === "left" ? "right" : "left" };
}
