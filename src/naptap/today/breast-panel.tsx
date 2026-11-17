import { LogButton } from "@/motion/log-button.tsx";
import { sideLetter, t } from "@/naptap/i18n.ts";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import type { BreastEntry, Locale, Side } from "@/naptap/domain/types.ts";
import { newOrEdit, type LoggerRoute } from "@/naptap/logger/logger-route.ts";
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
  onOpenLogger: (target: LoggerRoute) => void;
}) {
  const { resume: resumeSide, other: otherFeedSide } = feedSides(openFeed, feedSide, nextSide);
  return (
    <div id={id} className="naptap-glass naptap-diaper-panel" data-testid="sky-breast-panel">
      {lastFeed ? (
        <p className="naptap-medicine-dose">
          <span>
            {t(locale, "panel.lastFeed")}
            {lastFeed.side ? ` · ${lastFeed.side}` : ""}
          </span>
          <span className="naptap-medicine-ago">{lastFeed.ago}</span>
        </p>
      ) : null}
      {feeding ? (
        // Parar ends the feed, so a running side has no separate Terminar. A feed
        // left paused (from the edit page) keeps Terminar to end it.
        <div className={feedSide ? "naptap-diaper-acts naptap-diaper-acts-2" : "naptap-diaper-acts"}>
          {feedSide ? (
            <LogButton
              className="naptap-button naptap-button-primary"
              glyph="stop"
              running
              onClick={() => onTimer({ type: "end-feed" }, "breast")}
            >
              {t(locale, "timer.stop")} {sideLetter(feedSide, locale)}
            </LogButton>
          ) : (
            <LogButton
              className="naptap-button naptap-button-primary"
              onClick={() => onTimer({ type: "start-side", side: resumeSide }, "breast")}
            >
              {t(locale, "timer.resume")} {sideLetter(resumeSide, locale)}
            </LogButton>
          )}
          <LogButton
            className="naptap-button"
            onClick={() => onTimer({ type: "start-side", side: otherFeedSide }, "breast")}
          >
            {t(locale, "timer.resume")} {sideLetter(otherFeedSide, locale)}
          </LogButton>
          {feedSide ? null : (
            <LogButton
              className="naptap-button"
              glyph="stop"
              onClick={() => onTimer({ type: "end-feed" }, "breast")}
            >
              {t(locale, "action.end")}
            </LogButton>
          )}
        </div>
      ) : (
        <div className="naptap-diaper-acts naptap-diaper-acts-2">
          {(["left", "right"] as const).map((side) => (
            <LogButton
              key={side}
              className={side === nextSide ? "naptap-button naptap-button-primary" : "naptap-button"}
              data-next={side === nextSide ? "" : undefined}
              onClick={() => onTimer({ type: "start-side", side }, "breast")}
            >
              <span className="naptap-button-copy">
                <span>{t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight")}</span>
                {side === nextSide ? <small>{t(locale, "breast.next")}</small> : null}
              </span>
            </LogButton>
          ))}
        </div>
      )}
      <button
        type="button"
        className="naptap-form-link"
        onClick={() => onOpenLogger(newOrEdit({ kind: "breast" }, openFeed?.id ?? null))}
      >
        {t(locale, "action.fullForm")}
      </button>
    </div>
  );
}
