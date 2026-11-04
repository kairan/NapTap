import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/daybook/ui/activity-glyph";
import { t } from "@/daybook/i18n.ts";
import type { QuickAction } from "@/daybook/domain/quick-log.ts";
import type { Locale } from "@/daybook/domain/types.ts";
import type { LiveSession } from "./live-sessions.ts";

export function LiveCards({
  locale,
  lives,
  onQuickLog,
}: {
  locale: Locale;
  lives: LiveSession[];
  onQuickLog: (action: QuickAction) => void;
}) {
  return lives.map((live) => (
    <div
      key={live.kind}
      className={`sky-live ${live.kind === "feeding" ? "sky-k-breast" : "sky-k-sleep"}`}
    >
      <span className="sky-live-ic">
        <ActivityGlyph kind={live.kind === "feeding" ? "breast" : "sleep"} size="row" />
      </span>
      <div className="sky-live-copy">
        <b>
          {live.title} · {live.elapsed}
        </b>
        <small>
          {t(locale, "state.since")} {live.since}
        </small>
      </div>
      <LogButton glyph="stop" running onClick={() => onQuickLog(live.action)}>
        {live.label}
      </LogButton>
    </div>
  ));
}
