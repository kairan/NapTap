import { fill, sideLetter, t } from "@/naptap/i18n.ts";
import { activeSide, sideTotals } from "@/naptap/domain/log/breast.ts";
import { sleepActiveMs } from "@/naptap/domain/log/sleep.ts";
import type { NowState } from "@/naptap/domain/now-state.ts";
import {
  formatClock,
  formatDuration,
  formatSummaryDuration,
} from "@/naptap/domain/time.ts";
import type { LogEntry, Locale } from "@/naptap/domain/types.ts";
import type { WakeWindowHint } from "@/naptap/domain/wake-window.ts";

export function stateHeading(state: NowState, locale: Locale): string {
  if (state.kind === "neutral") return t(locale, "state.neutral");
  if (state.kind === "awake") return t(locale, "state.awake");
  if (state.kind === "sleeping") return t(locale, "state.sleeping");
  let heading = t(locale, "state.feeding");
  if (!state.paused && state.side) {
    heading = `${heading} ${sideLetter(state.side, locale)}`;
  }
  return heading;
}

export function stateKicker(state: NowState, locale: Locale): string {
  if (state.kind === "awake") return t(locale, "journal.awakeFor");
  return stateHeading(state, locale);
}

// Where time awake sits against the typical band. The arc draws the typical band ahead of the sun,
// and this describes it for a screen reader. It never names a clock time or counts down.
const GAUGE_KEY = {
  before: "hint.gaugeBefore",
  inside: "hint.gaugeInside",
  after: "hint.gaugeAfter",
} as const;

export function gaugeDescription(
  hint: Extract<WakeWindowHint, { kind: "hint" }>,
  locale: Locale,
): string {
  return fill(t(locale, GAUGE_KEY[hint.place]), {
    elapsed: formatSummaryDuration(hint.elapsedMs),
    min: formatSummaryDuration(hint.bandMinMs),
    max: formatSummaryDuration(hint.bandMaxMs),
  });
}

// A timed entry reads as its span, so a finished one shows when it ended and a running one says
// so; an instant shows only its time.
export function timeSpan(start: Date, entry: LogEntry | undefined, locale: Locale): string {
  const timed =
    entry?.kind === "sleep" ||
    entry?.kind === "breast" ||
    (entry?.kind === "custom" && entry.mode === "timer");
  if (!timed) return formatClock(start);
  // The entry's own start, so a timer that began yesterday evening keeps its real clock time
  // even though the journal clips its row to today.
  const end = entry.endedAt === null ? t(locale, "timer.inProgress") : formatClock(new Date(entry.endedAt));
  return `${formatClock(new Date(entry.startedAt))} – ${end}`;
}

// A running row counts seconds, like the old list; the big number above stays in minutes.
export function recentValueLabel(
  entry: LogEntry | undefined,
  rowValue: string,
  now: Date,
  locale: Locale,
): string {
  if (!entry) return rowValue;
  if (entry.kind === "sleep" && entry.endedAt === null) {
    return formatDuration(sleepActiveMs(entry, now), locale);
  }
  if (entry.kind === "breast" && entry.endedAt === null) {
    const side = activeSide(entry);
    if (side) {
      const totals = sideTotals(entry, now);
      return formatDuration(totals[side], locale);
    }
    return "";
  }
  if (entry.kind === "custom" && entry.mode === "timer" && entry.endedAt === null) {
    return formatDuration(Math.max(0, now.getTime() - Date.parse(entry.startedAt)), locale);
  }
  if (entry.kind === "breast") {
    // The title already names the side; the mock shows only the time.
    const totals = sideTotals(entry, now);
    return formatSummaryDuration(totals.left + totals.right);
  }
  return rowValue;
}

export type NextSleep = { startMs: number; endMs: number; past: boolean };

/**
 * Hoje's next-sleep line. A window that has gone by says when it ended instead of naming a time
 * already behind the parent; a window of one minute (the 2-year row, or min equal to max) says
 * "around", so it never reads as an exact prediction.
 */
export function nextSleepText(next: NextSleep, locale: Locale): string {
  const from = formatClock(new Date(next.startMs));
  const to = formatClock(new Date(next.endMs));
  if (next.past) return fill(t(locale, "routine.nextSleepPast"), { time: to });
  // From the instants, not the printed times: when the clocks go back, an hour-long window can
  // start and end at the same clock reading, and it is still a window.
  if (next.endMs - next.startMs < 60_000) {
    return fill(t(locale, "routine.nextSleepAround"), { time: from });
  }
  return fill(t(locale, "routine.nextSleep"), { time: `${from} – ${to}` });
}
