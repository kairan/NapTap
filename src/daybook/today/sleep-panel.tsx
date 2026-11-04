import { LogButton } from "@/motion/log-button.tsx";
import { fill, t } from "@/daybook/i18n.ts";
import { sleepActiveMs } from "@/daybook/domain/log.ts";
import type { QuickAction } from "@/daybook/domain/quick-log.ts";
import { formatClock, formatLiveDuration } from "@/daybook/domain/time.ts";
import type { Locale, SleepEntry } from "@/daybook/domain/types.ts";
import type { LoggerTarget } from "@/daybook/logger/logger-target.ts";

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
  onOpenLogger: (target: LoggerTarget) => void;
}) {
  return (
    <div id={id} className="sky-glass sky-diaper-panel" data-testid="sky-sleep-panel">
      {asleep && runningSleep ? (
        <p className="sky-medicine-dose">
          <span>
            {fill(t(locale, "panel.asleepSince"), {
              time: formatClock(new Date(runningSleep.startedAt)),
            })}
          </span>
          <span className="sky-medicine-ago sky-tabular">
            {formatLiveDuration(sleepActiveMs(runningSleep, now))}
          </span>
        </p>
      ) : lastSleep ? (
        <p className="sky-medicine-dose">
          <span>{t(locale, "panel.lastSleep")}</span>
          <span className="sky-medicine-ago">{lastSleep.ago}</span>
        </p>
      ) : null}
      <LogButton
        className="sky-btn sky-btn-pri sky-panel-wide"
        glyph={asleep ? "stop" : "start"}
        running={asleep}
        onClick={() => onTimer({ type: asleep ? "stop-sleep" : "start-sleep" }, "sleep")}
      >
        {t(locale, asleep ? "action.woke" : "action.sleep")}
      </LogButton>
      {/* Asleep, it opens the running sleep; awake, a sleep to type in or start. */}
      <button
        type="button"
        className="sky-form-link"
        onClick={() =>
          onOpenLogger({ kind: "sleep", editId: asleep ? (runningSleep?.id ?? null) : null })
        }
      >
        {t(locale, "action.fullForm")}
      </button>
    </div>
  );
}
