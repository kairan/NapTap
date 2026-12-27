import { fill, sideLetter, t } from "@/naptap/i18n.ts";
import { isTimed } from "@/naptap/domain/entry-span.ts";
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
import type { Bedtime } from "@/naptap/domain/bedtime.ts";
import type { NapAllowance } from "@/naptap/domain/nap-total.ts";

export function stateHeading(state: NowState, locale: Locale): string {
  if (state.kind === "neutral") return t(locale, "state.neutral");
  if (state.kind === "awake") return t(locale, "state.awake");
  if (state.kind === "sleeping") return t(locale, "state.sleeping");
  const heading = t(locale, "state.feeding");
  switch (state.feed.phase) {
    case "running":
      return `${heading} ${sideLetter(state.feed.side, locale)}`;
    case "paused":
      return heading;
  }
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
  if (!entry || !isTimed(entry)) return formatClock(start);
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
    return formatDuration(totals.left + totals.right, locale);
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

/** Soneca total's figure: the length as Dia's summary writes it ("2h 45min"), and the count. */
export function napTotalText(
  total: { count: number; ms: number },
  locale: Locale,
): { value: string; detail: string } {
  return {
    value: formatSummaryDuration(total.ms),
    detail:
      total.count === 1
        ? t(locale, "today.napOne")
        : fill(t(locale, "today.napMany"), { n: String(total.count) }),
  };
}

/**
 * The line under Soneca total: what is left before the top of the nap time for the age ("sobra"),
 * and, under the minimum, the minimum too, so the warning colour is never the only sign.
 */
export function napAllowanceText(allowance: NapAllowance, locale: Locale): string {
  const time = formatSummaryDuration(allowance.leftMs);
  switch (allowance.place) {
    case "under":
      return fill(t(locale, "today.napUnder"), { min: formatSummaryDuration(allowance.minMs), time });
    case "inside":
      return fill(t(locale, "today.napLeft"), { time });
    case "over":
      return fill(t(locale, "today.napOver"), { max: formatSummaryDuration(allowance.maxMs) });
  }
}

/**
 * Entrada sono noturno's figure: a window, never one predicted minute: a
 * range is honest, a minute is a guess. A window under a minute (min equal to max in Rotina) says "por volta das".
 */
export function bedtimeText(bedtime: Bedtime, locale: Locale): string {
  switch (bedtime.kind) {
    case "window": {
      // Gone by with the baby still awake: when it ended, not a time already behind the parent,
      // as Próximo sono says it.
      if (bedtime.past) return fill(t(locale, "today.bedtimePast"), { time: formatClock(new Date(bedtime.endMs)) });
      const from = formatClock(new Date(bedtime.startMs));
      if (bedtime.endMs - bedtime.startMs < 60_000) {
        return fill(t(locale, "today.bedtimeAround"), { time: from });
      }
      return `${from} – ${formatClock(new Date(bedtime.endMs))}`;
    }
    case "started":
      return t(locale, "today.bedtimeStarted");
    case "no-nap":
      return t(locale, "today.bedtimeNoNap");
    case "needs-birth-date":
      return t(locale, "today.bedtimeNoAge");
  }
}
