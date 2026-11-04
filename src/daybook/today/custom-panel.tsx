import { LogButton } from "@/motion/log-button.tsx";
import { fill, t } from "@/daybook/i18n.ts";
import type { QuickAction } from "@/daybook/domain/quick-log.ts";
import type { CustomEntry, EventType, Locale } from "@/daybook/domain/types.ts";
import type { LoggerTarget } from "@/daybook/logger/logger-target.ts";

export function CustomPanel({
  id,
  locale,
  type,
  running,
  last,
  onTimer,
  onRepeat,
  onOpenLogger,
}: {
  id: string;
  locale: Locale;
  type: EventType;
  // The timer of this type that is running, for a timed type.
  running: CustomEntry | null;
  // How long ago this type last happened.
  last: string | null;
  onTimer: (action: QuickAction, orb: string) => void;
  onRepeat: (typeId: string) => void;
  onOpenLogger: (target: LoggerTarget) => void;
}) {
  return (
    <div id={id} className="sky-glass sky-diaper-panel" data-testid="sky-custom-panel">
      {last ? (
        <p className="sky-medicine-dose">
          <span>{type.name}</span>
          <span className="sky-medicine-ago">{last}</span>
        </p>
      ) : null}
      {type.timed ? (
        <LogButton
          className="sky-btn sky-btn-pri sky-panel-wide"
          glyph={running ? "stop" : "start"}
          running={Boolean(running)}
          onClick={() =>
            onTimer(
              running
                ? { type: "stop-custom", typeId: type.id }
                : { type: "start-custom", typeId: type.id },
              `custom:${type.id}`,
            )
          }
        >
          {t(locale, running ? "timer.stop" : "timer.start")}
        </LogButton>
      ) : (
        <>
          <LogButton
            className="sky-btn sky-btn-pri sky-panel-wide"
            data-testid="sky-custom-confirm"
            onClick={() => onRepeat(type.id)}
          >
            {fill(t(locale, "action.repeatNamed"), { name: type.name })}
          </LogButton>
          <button
            type="button"
            className="sky-form-link"
            onClick={() => onOpenLogger({ kind: "custom", typeId: type.id, editId: null })}
          >
            {t(locale, "action.otherEvent")}
          </button>
        </>
      )}
      {/* Running, it opens the running entry; stopped, one to type in or start, like Sono. */}
      {type.timed ? (
        <button
          type="button"
          className="sky-form-link"
          onClick={() =>
            onOpenLogger({ kind: "custom", typeId: type.id, editId: running?.id ?? null })
          }
        >
          {t(locale, "action.fullForm")}
        </button>
      ) : null}
    </div>
  );
}
