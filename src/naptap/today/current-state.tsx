import type { ReactNode } from "react";
import { fill, t } from "@/naptap/i18n.ts";
import type { DayJournal } from "@/naptap/domain/journal-layout.ts";
import type { NowState } from "@/naptap/domain/now-state.ts";
import { formatClock, formatLiveDuration } from "@/naptap/domain/time.ts";
import type { EventType, Locale } from "@/naptap/domain/types.ts";
import type { NextSleep, WakeWindowHint } from "@/naptap/domain/wake-window.ts";
import { gaugeDescription, nextSleepText, stateKicker } from "./labels.ts";
import { DayBar } from "./day-bar.tsx";

function LiveDuration({ ms }: { ms: number }) {
  const parts = formatLiveDuration(ms).split(/(\d+)/);
  return (
    <b className="naptap-live-num">
      {parts.map((part, index) =>
        /^\d+$/.test(part) ? <span key={index}>{part}</span> : <small key={index}>{part}</small>,
      )}
    </b>
  );
}

/** The top of Hoje: what the baby is doing and for how long, the day so far, and the next sleep. */
export function CurrentState({
  locale,
  journal,
  eventTypes,
  hint,
  wakeBand,
  nextSleep,
  state,
  cards,
}: {
  locale: Locale;
  journal: DayJournal;
  eventTypes: readonly EventType[];
  hint: WakeWindowHint;
  wakeBand: { startMinute: number; endMinute: number } | null;
  nextSleep: NextSleep | null;
  state: NowState;
  /** The sleep cards, under the day bar, while there is no Plano de hoje. */
  cards?: ReactNode;
}) {
  // The meta line is left out when it would be empty, so it does not keep its top margin.
  const showSince = state.kind !== "neutral";
  const showLastFeed = state.sinceLastFeedMs !== null && state.kind !== "feeding";
  return (
    <section className="naptap-current">
      <div className="naptap-center">
        {/* Only the state is live: it speaks when a sleep or feed starts or stops, and the
            minutes below it change without a word. */}
        <small role="status">{stateKicker(state, locale)}</small>
        {state.kind !== "neutral" ? <LiveDuration ms={state.elapsedMs} /> : null}
        {showSince || showLastFeed ? (
          <p className="naptap-center-meta">
            {showSince ? (
              <span>
                {t(locale, "state.since")} {formatClock(new Date(state.kind === "feeding" ? state.feed.since : state.since))}
              </span>
            ) : null}
            {showSince && showLastFeed ? " · " : null}
            {showLastFeed ? (
              <span>
                {fill(t(locale, "state.lastFeed"), {
                  time: formatLiveDuration(state.sinceLastFeedMs ?? 0),
                })}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
      <DayBar
        journal={journal}
        eventTypes={eventTypes}
        wakeBand={wakeBand}
        description={hint.kind === "hint" ? gaugeDescription(hint, locale) : null}
      />
      {cards}
      {nextSleep ? (
        <p className="naptap-center-next" data-testid="next-sleep">
          {nextSleepText(nextSleep, locale)}
        </p>
      ) : null}
    </section>
  );
}
