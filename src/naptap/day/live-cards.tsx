import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { t } from "@/naptap/i18n.ts";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import type { Locale } from "@/naptap/domain/types.ts";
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
      className={`naptap-live ${live.kind === "feeding" ? "naptap-kind-breast" : "naptap-kind-sleep"}`}
    >
      <span className="naptap-live-icon">
        <ActivityGlyph kind={live.kind === "feeding" ? "breast" : "sleep"} size="row" />
      </span>
      <div className="naptap-live-copy">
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
