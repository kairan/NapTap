import { t } from "@/daybook/i18n.ts";
import type { DayJournal } from "@/daybook/domain/journal-layout.ts";
import type { NowState } from "@/daybook/domain/now-state.ts";
import { formatClock, formatLiveDuration } from "@/daybook/domain/time.ts";
import type { Locale } from "@/daybook/domain/types.ts";
import type { WakeWindowHint } from "@/daybook/domain/wake-window.ts";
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

export function SkyArc({
  locale,
  journal,
  hint,
  wakeBand,
  state,
}: {
  locale: Locale;
  journal: DayJournal;
  hint: WakeWindowHint;
  wakeBand: { startMinute: number; endMinute: number } | null;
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
                {t(locale, "state.lastFeed").replace(
                  "{time}",
                  formatLiveDuration(state.sinceLastFeedMs ?? 0),
                )}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </section>
  );
}
