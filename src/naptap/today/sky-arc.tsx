import { fill, t } from "@/naptap/i18n.ts";
import type { DayJournal } from "@/naptap/domain/journal-layout.ts";
import type { NowState } from "@/naptap/domain/now-state.ts";
import { formatClock, formatLiveDuration } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import type { WakeWindowHint } from "@/naptap/domain/wake-window.ts";
import { gaugeDescription, stateKicker } from "./labels.ts";
import { SunPath, sunAnchor } from "./sun-path.tsx";

function LiveDuration({ ms }: { ms: number }) {
  const parts = formatLiveDuration(ms).split(/(\d+)/);
  return (
    <b className="sky-live-num">
      {parts.map((part, index) =>
        /^\d+$/.test(part) ? <span key={index}>{part}</span> : <small key={index}>{part}</small>,
      )}
    </b>
  );
}

function clockSpan({ startMs, endMs }: { startMs: number; endMs: number }): string {
  const from = formatClock(new Date(startMs));
  const to = formatClock(new Date(endMs));
  return from === to ? from : `${from} – ${to}`;
}

export function SkyArc({
  locale,
  journal,
  hint,
  wakeBand,
  nextSleep,
  state,
}: {
  locale: Locale;
  journal: DayJournal;
  hint: WakeWindowHint;
  wakeBand: { startMinute: number; endMinute: number } | null;
  nextSleep: { startMs: number; endMs: number } | null;
  state: NowState;
}) {
  // The meta line is left out when it would be empty, so it does not keep its top margin.
  const showSince = state.kind !== "neutral";
  const showLastFeed = state.sinceLastFeedMs !== null && state.kind !== "feeding";
  return (
    <section className="sky-arc">
      <div
        className="sky-arc-stage"
        {...(hint.kind === "hint"
          ? { role: "img", "aria-label": gaugeDescription(hint, locale) }
          : {})}
      >
        <SunPath journal={journal} wakeBand={wakeBand} />
        {journal.now ? <span className="sky-sun" style={sunAnchor(journal.now.minute)} /> : null}
      </div>
      <div className="sky-center">
        {/* Only the state is live: it speaks when a sleep or feed starts or stops, and the
            minutes below it change without a word. */}
        <small role="status">{stateKicker(state, locale)}</small>
        {state.kind !== "neutral" ? <LiveDuration ms={state.elapsedMs} /> : null}
        {showSince || showLastFeed ? (
          <p className="sky-center-meta">
            {showSince ? (
              <span>
                {t(locale, "state.since")} {formatClock(new Date(state.since))}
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
        {nextSleep ? (
          <p className="sky-center-next" data-testid="next-sleep">
            {fill(t(locale, "routine.nextSleep"), { time: clockSpan(nextSleep) })}
          </p>
        ) : null}
      </div>
    </section>
  );
}
