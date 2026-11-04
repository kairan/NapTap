import { sideLetter, t } from "@/daybook/i18n.ts";
import { formatAgo, formatDuration, formatLiveDuration } from "@/daybook/domain/time.ts";
import type { Locale, Side } from "@/daybook/domain/types.ts";

export function runningSubtitle(locale: Locale, endedAt: string | null, now: number): string {
  if (endedAt === null) return t(locale, "timer.inProgressEllipsis");
  return `${t(locale, "card.ended")}: ${formatAgo(now - Date.parse(endedAt), locale)}`;
}

// A running timer shows whole minutes, like Início; once it has an end the page shows it exact.
export function durationLabel(ms: number, running: boolean, locale: Locale): string {
  return running ? formatLiveDuration(ms) : formatDuration(ms, locale);
}

// The live label belongs to the side that is going now. The other side keeps its real
// time: "0 s" before it starts, and the seconds it already finished with.
export function sideDurationLabel(ms: number, active: boolean, locale: Locale): string {
  return active ? formatLiveDuration(ms) : formatDuration(ms, locale);
}

/**
 * While a side runs, each button names its move: stop this side, or switch to the other.
 * On a finished session they take it back up on that side.
 */
export function sideLabel(
  locale: Locale,
  side: Side,
  running: Side | null,
  finished: boolean,
): string {
  if (finished) return `(${sideLetter(side, locale)}) ${t(locale, "timer.resume")}`;
  if (running === null) return t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight");
  const verb = running === side ? t(locale, "timer.stop") : t(locale, "timer.resume");
  return `(${sideLetter(side, locale)}) ${verb}`;
}
