import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import { SleepTag } from "@/naptap/ui/sleep-tag.tsx";
import { t } from "@/naptap/i18n.ts";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import type { LiveSession } from "./live-sessions.ts";

export function LiveCards({
  locale,
  lives,
  onEdit,
  onQuickLog,
}: {
  locale: Locale;
  lives: LiveSession[];
  onEdit: (id: string) => void;
  onQuickLog: (action: QuickAction) => void;
}) {
  const flipTap = useFlipTap();
  // Ending the feed slides the sleep's card up under the finger, so the control is the place, not
  // the entry: a double tap on Terminar neither wakes the baby nor opens the sleep.
  const allowTap = (slot: number, tap: "open" | "stop", live: LiveSession) =>
    flipTap(`live-card-${slot}`, `${tap}:${live.entryId}`);

  return lives.map((live, slot) => (
    <div
      key={live.kind}
      className={`naptap-live ${live.kind === "feeding" ? "naptap-kind-breast" : "naptap-kind-sleep"}`}
    >
      <button
        type="button"
        className="naptap-live-open"
        onClick={() => {
          if (allowTap(slot, "open", live)) onEdit(live.entryId);
        }}
      >
        <span className="naptap-live-icon">
          {live.sleepKind ? (
            <ActivityGlyph kind="sleep" sleep={{ kind: live.sleepKind, running: true }} size="row" />
          ) : (
            <ActivityGlyph kind={live.kind === "feeding" ? "breast" : "sleep"} size="row" />
          )}
        </span>
        <span className="naptap-live-copy">
          {live.sleepKind ? (
            <span className="naptap-live-head">
              <b>
                {live.title} · {live.elapsed}
              </b>
              <SleepTag look={{ kind: live.sleepKind, running: true }} locale={locale} />
            </span>
          ) : (
            <b>
              {live.title} · {live.elapsed}
            </b>
          )}
          <small>
            {t(locale, "state.since")} {live.since}
          </small>
        </span>
      </button>
      <LogButton
        className="naptap-live-stop"
        glyph="stop"
        running={live.running}
        onClick={() => {
          if (allowTap(slot, "stop", live)) onQuickLog(live.action);
        }}
      >
        {live.label}
      </LogButton>
    </div>
  ));
}
