import { t } from "@/daybook/i18n.ts";
import { sleepActiveMs } from "@/daybook/domain/log.ts";
import type { NowState } from "@/daybook/domain/now-state.ts";
import type { QuickAction } from "@/daybook/domain/quick-log.ts";
import { formatClock, formatDuration } from "@/daybook/domain/time.ts";
import type { DaybookEntry, Locale, SleepEntry } from "@/daybook/domain/types.ts";

export type LiveSession = {
  kind: "sleeping" | "feeding";
  elapsed: string;
  since: string;
  label: string;
  action: QuickAction;
  title: string;
};

// The cards for what runs now: a feed, a sleep, or a sleep under a feed. The live sessions
// belong to today (`isToday`): on another day they would sit above that day's blocks, and
// Acordou / Terminar would still end today's entry.
export function liveSessions(
  state: NowState,
  entries: readonly DaybookEntry[],
  now: Date,
  isToday: boolean,
  locale: Locale,
): LiveSession[] {
  const lives: LiveSession[] = [];
  if (isToday && state.kind === "feeding") {
    lives.push({
      kind: "feeding",
      elapsed: formatDuration(state.elapsedMs, locale),
      since: formatClock(new Date(state.since)),
      label: t(locale, "action.end"),
      action: { type: "end-feed" },
      title: t(locale, "state.feeding"),
    });
    if (state.sleepingSince) {
      const sleepingSince = Date.parse(state.sleepingSince);
      // Same open sleep as the sleep-only card, so a pause stays out of this length too.
      const sleep = entries.find(
        (entry): entry is SleepEntry =>
          entry.kind === "sleep" &&
          entry.endedAt === null &&
          entry.startedAt === state.sleepingSince,
      );
      lives.push({
        kind: "sleeping",
        elapsed: formatDuration(
          sleep ? sleepActiveMs(sleep, now) : Math.max(0, now.getTime() - sleepingSince),
          locale,
        ),
        since: formatClock(new Date(state.sleepingSince)),
        label: t(locale, "action.woke"),
        action: { type: "stop-sleep" },
        title: t(locale, "state.sleeping"),
      });
    }
  } else if (isToday && state.kind === "sleeping") {
    lives.push({
      kind: "sleeping",
      elapsed: formatDuration(state.elapsedMs, locale),
      since: formatClock(new Date(state.since)),
      label: t(locale, "action.woke"),
      action: { type: "stop-sleep" },
      title: t(locale, "state.sleeping"),
    });
  }
  return lives;
}
