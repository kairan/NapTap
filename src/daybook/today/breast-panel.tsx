import { LogButton } from "@/motion/log-button.tsx";
import { sideLetter, t } from "@/daybook/i18n.ts";
import type { QuickAction } from "@/daybook/domain/quick-log.ts";
import type { BreastEntry, Locale, Side } from "@/daybook/domain/types.ts";
import type { LoggerTarget } from "@/daybook/logger/logger-target.ts";
import { feedSides } from "./feed-sides.ts";

export function BreastPanel({
  id,
  locale,
  feeding,
  feedSide,
  openFeed,
  nextSide,
  lastFeed,
  onTimer,
  onOpenLogger,
}: {
  id: string;
  locale: Locale;
  feeding: boolean;
  // The side running now, null when the feed is paused.
  feedSide: Side | null;
  openFeed: BreastEntry | null;
  nextSide: Side;
  lastFeed: { ago: string; side: string | null } | null;
  onTimer: (action: QuickAction, orb: string) => void;
  onOpenLogger: (target: LoggerTarget) => void;
}) {
  const { resume: resumeSide, other: otherFeedSide } = feedSides(openFeed, feedSide, nextSide);
  return (
    <div id={id} className="sky-glass sky-diaper-panel" data-testid="sky-breast-panel">
      {lastFeed ? (
        <p className="sky-medicine-dose">
          <span>
            {t(locale, "panel.lastFeed")}
            {lastFeed.side ? ` · ${lastFeed.side}` : ""}
          </span>
          <span className="sky-medicine-ago">{lastFeed.ago}</span>
        </p>
      ) : null}
      {feeding ? (
        // Parar ends the feed, so a running side has no separate Terminar. A feed
        // left paused (from the edit page) keeps Terminar to end it.
        <div className={feedSide ? "sky-diaper-acts sky-diaper-acts-2" : "sky-diaper-acts"}>
          {feedSide ? (
            <LogButton
              className="sky-btn sky-btn-pri"
              glyph="stop"
              running
              onClick={() => onTimer({ type: "end-feed" }, "breast")}
            >
              {t(locale, "timer.stop")} {sideLetter(feedSide, locale)}
            </LogButton>
          ) : (
            <LogButton
              className="sky-btn sky-btn-pri"
              onClick={() => onTimer({ type: "start-side", side: resumeSide }, "breast")}
            >
              {sideLetter(resumeSide, locale)} ▶
            </LogButton>
          )}
          <LogButton
            className="sky-btn"
            onClick={() => onTimer({ type: "start-side", side: otherFeedSide }, "breast")}
          >
            {sideLetter(otherFeedSide, locale)} ▶
          </LogButton>
          {feedSide ? null : (
            <LogButton
              className="sky-btn"
              glyph="stop"
              onClick={() => onTimer({ type: "end-feed" }, "breast")}
            >
              {t(locale, "action.end")}
            </LogButton>
          )}
        </div>
      ) : (
        <div className="sky-diaper-acts sky-diaper-acts-2">
          {(["left", "right"] as const).map((side) => (
            <LogButton
              key={side}
              className={side === nextSide ? "sky-btn sky-btn-pri" : "sky-btn"}
              data-next={side === nextSide ? "" : undefined}
              onClick={() => onTimer({ type: "start-side", side }, "breast")}
            >
              <span className="sky-btn-copy">
                <span>{t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight")}</span>
                {side === nextSide ? <small>{t(locale, "breast.next")}</small> : null}
              </span>
            </LogButton>
          ))}
        </div>
      )}
      <button
        type="button"
        className="sky-form-link"
        onClick={() => onOpenLogger({ kind: "breast", editId: openFeed?.id ?? null })}
      >
        {t(locale, "action.fullForm")}
      </button>
    </div>
  );
}
