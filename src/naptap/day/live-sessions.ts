import { t } from "@/naptap/i18n.ts";
import { sleepActiveMs, sleepKindOf } from "@/naptap/domain/log/sleep.ts";
import { openEntry } from "@/naptap/domain/log/open-entry.ts";
import type { NowState } from "@/naptap/domain/now-state.ts";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import { formatClock, formatDuration } from "@/naptap/domain/time.ts";
import type { LogEntry, Locale, SleepEntry, SleepKind } from "@/naptap/domain/types.ts";

export type LiveSession = {
  /** The running entry, which the card opens. */
  entryId: string;
  kind: "sleeping" | "feeding";
  /** False on a paused feed: Terminar is there, but no side is running, so its button does not pulse. */
  running: boolean;
  elapsed: string;
  since: string;
  label: string;
  action: QuickAction;
  title: string;
  /** A running sleep's kind, for its glyph; null on a feed. */
  sleepKind: SleepKind | null;
};

// The cards for what runs now: a feed, a sleep, or a sleep under a feed. The live sessions
// belong to today (`isToday`): on another day they would sit above that day's blocks, and
// Acordou / Terminar would still end today's entry.
export function liveSessions(
  state: NowState,
  entries: readonly LogEntry[],
  now: Date,
  isToday: boolean,
  locale: Locale,
): LiveSession[] {
  const lives: LiveSession[] = [];
  const feed = openEntry(entries, "breast");
  const openSleep = openEntry(entries, "sleep");
  if (isToday && state.kind === "feeding" && feed) {
    lives.push({
      entryId: feed.id,
      kind: "feeding",
      running: state.feed.phase === "running",
      elapsed: formatDuration(state.elapsedMs, locale),
      since: formatClock(new Date(state.feed.since)),
      label: t(locale, "action.end"),
      action: { type: "end-feed" },
      title: t(locale, "state.feeding"),
      sleepKind: null,
    });
    // The open sleep under the feed, by its id. Same length as the sleep-only card, so a pause
    // stays out of it too.
    const sleep = entries.find((entry): entry is SleepEntry => entry.id === state.sleepId && entry.kind === "sleep");
    if (sleep) {
      lives.push({
        entryId: sleep.id,
        kind: "sleeping",
        running: true,
        elapsed: formatDuration(sleepActiveMs(sleep, now), locale),
        since: formatClock(new Date(sleep.startedAt)),
        label: t(locale, "action.woke"),
        action: { type: "stop-sleep" },
        title: t(locale, "state.sleeping"),
        sleepKind: sleepKindOf(sleep),
      });
    }
  } else if (isToday && state.kind === "sleeping" && openSleep) {
    lives.push({
      entryId: openSleep.id,
      kind: "sleeping",
      running: true,
      elapsed: formatDuration(state.elapsedMs, locale),
      since: formatClock(new Date(state.since)),
      label: t(locale, "action.woke"),
      action: { type: "stop-sleep" },
      title: t(locale, "state.sleeping"),
      sleepKind: sleepKindOf(openSleep),
    });
  }
  return lives;
}
