import type { ReactNode } from "react";
import { fill, t } from "@/naptap/i18n.ts";
import type { DayJournal } from "@/naptap/domain/journal-layout.ts";
import type { NowState } from "@/naptap/domain/now-state.ts";
import { formatClock, formatLiveDuration } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import type { WakeWindowHint } from "@/naptap/domain/wake-window.ts";
import { gaugeDescription, nextSleepText, stateKicker, type NextSleep } from "./labels.ts";
import { SunPath, sunAnchor } from "./sun-path.tsx";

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

export function SkyArc({
  locale,
  journal,
  hint,
  wakeBand,
  nextSleep,
  state,
  cards,
}: {
  locale: Locale;
  journal: DayJournal;
  hint: WakeWindowHint;
  wakeBand: { startMinute: number; endMinute: number } | null;
  nextSleep: NextSleep | null;
  state: NowState;
  /** The nap total and the night's window, at the foot of the arc. */
  cards?: ReactNode;
}) {
  // The meta line is left out when it would be empty, so it does not keep its top margin.
  const showSince = state.kind !== "neutral";
  const showLastFeed = state.sinceLastFeedMs !== null && state.kind !== "feeding";
  return (
    <section className="sky-arc">
      {/* The frame is what the centre is placed against, so the line under the horizon does not
          move it. */}
      <div className="sky-arc-frame">
        <div
          className="sky-arc-stage"
          {...(hint.kind === "hint"
            ? { role: "img", "aria-label": gaugeDescription(hint, locale) }
            : {})}
        >
          <SunPath journal={journal} wakeBand={wakeBand} />
          {journal.now ? <span className="sky-sun" style={sunAnchor(journal.now.minute)} /> : null}
        </div>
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
      </div>
      {cards}
      {/* Under the horizon, not inside the arc: one more line there pushed the state word up into
          the sun's path around midday. */}
      {nextSleep ? (
        <p className="naptap-center-next" data-testid="next-sleep">
          {nextSleepText(nextSleep, locale)}
        </p>
      ) : null}
    </section>
  );
}
