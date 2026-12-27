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
import type { NextSleep, WakeWindowHint } from "@/naptap/domain/wake-window.ts";
import type { Bedtime } from "@/naptap/domain/bedtime.ts";
import type { DayPlan } from "@/naptap/domain/day-plan.ts";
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

// Where time awake sits against the wake window. The day bar draws the window, and this describes it
// for a screen reader. It never names a clock time or counts down.
export function gaugeDescription(
  hint: Extract<WakeWindowHint, { kind: "hint" }>,
  locale: Locale,
): string {
  return fill(t(locale, hint.past ? "hint.gaugeAfter" : "hint.gaugeInside"), {
    elapsed: formatSummaryDuration(hint.elapsedMs),
    window: formatSummaryDuration(hint.windowMs),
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

/**
 * Hoje's next-sleep line. It says "around", so the hour never reads as an exact prediction, and once
 * the window has gone by it says when that was instead of naming an hour already behind the parent.
 */
export function nextSleepText(next: NextSleep, locale: Locale): string {
  return fill(t(locale, next.past ? "routine.nextSleepPast" : "routine.nextSleep"), {
    time: formatClock(new Date(next.atMs)),
  });
}

/**
 * Whether Hoje keeps the next-sleep line. Where Plano de hoje counts the next sleep from the last
 * one, it already names the hour, to the nearest five minutes, and the two would disagree by a
 * minute or two. It does not where it plans no naps (from 13 months), nor can it say that the
 * window has gone by: its hour just moves on with the clock. Once the night has begun there is no
 * next sleep to wait for, nor through a waking in it.
 */
export function nextSleepLine(next: NextSleep | null, plan: DayPlan | null): NextSleep | null {
  if (next === null || plan?.kind !== "plan") return next;
  if (plan.night.started) return null;
  return next.past || plan.night.window === null ? next : null;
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

/** Entrada sono noturno's figure and the line under it, while no plan gives the hour. */
export function bedtimeText(bedtime: Bedtime, locale: Locale): { value: string; note: string | null } {
  switch (bedtime.kind) {
    case "started":
      return { value: t(locale, "today.bedtimeStarted"), note: null };
    case "no-wake":
      return { value: t(locale, "today.bedtimeNone"), note: t(locale, "today.bedtimeNoWake") };
    case "needs-birth-date":
      return { value: t(locale, "today.bedtimeNone"), note: null };
  }
}
