import { LogButton } from "@/motion/log-button.tsx";
import { fill, t } from "@/naptap/i18n.ts";
import { sleepActiveMs } from "@/naptap/domain/log/sleep.ts";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import { formatClock, formatLiveDuration } from "@/naptap/domain/time.ts";
import type { Locale, SleepEntry } from "@/naptap/domain/types.ts";
import { newOrEdit, type LoggerRoute } from "@/naptap/logger/logger-route.ts";

export function SleepPanel({
  id,
  locale,
  now,
  asleep,
  runningSleep,
  lastSleep,
  onTimer,
  onOpenLogger,
}: {
  id: string;
  locale: Locale;
  now: Date;
  asleep: boolean;
  runningSleep: SleepEntry | null;
  lastSleep: { ago: string } | null;
  onTimer: (action: QuickAction, orb: string) => void;
  onOpenLogger: (target: LoggerRoute) => void;
}) {
  return (
    <div id={id} className="naptap-glass naptap-diaper-panel" data-testid="sky-sleep-panel">
      {asleep && runningSleep ? (
        <p className="naptap-medicine-dose">
          <span>
            {fill(t(locale, "panel.asleepSince"), {
              time: formatClock(new Date(runningSleep.startedAt)),
            })}
          </span>
          <span className="naptap-medicine-ago naptap-tabular">
            {formatLiveDuration(sleepActiveMs(runningSleep, now))}
          </span>
        </p>
      ) : lastSleep ? (
        <p className="naptap-medicine-dose">
          <span>{t(locale, "panel.lastSleep")}</span>
          <span className="naptap-medicine-ago">{lastSleep.ago}</span>
        </p>
      ) : null}
      <LogButton
        className="naptap-button naptap-button-primary naptap-panel-wide"
        glyph={asleep ? "stop" : "start"}
        running={asleep}
        onClick={() => onTimer({ type: asleep ? "stop-sleep" : "start-sleep" }, "sleep")}
      >
        {t(locale, asleep ? "action.woke" : "action.sleep")}
      </LogButton>
      {/* Asleep, it opens the running sleep; awake, a sleep to type in or start. */}
      <button
        type="button"
        className="naptap-form-link"
        onClick={() =>
          onOpenLogger(newOrEdit({ kind: "sleep" }, asleep ? (runningSleep?.id ?? null) : null))
        }
      >
        {t(locale, "action.fullForm")}
      </button>
    </div>
  );
}
