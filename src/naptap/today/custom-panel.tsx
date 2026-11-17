import { LogButton } from "@/motion/log-button.tsx";
import { fill, t } from "@/naptap/i18n.ts";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import type { CustomEntry, EventType, Locale } from "@/naptap/domain/types.ts";
import { newOrEdit, type LoggerRoute } from "@/naptap/logger/logger-route.ts";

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
  onOpenLogger: (target: LoggerRoute) => void;
}) {
  return (
    <div id={id} className="naptap-glass naptap-diaper-panel" data-testid="sky-custom-panel">
      {last ? (
        <p className="naptap-medicine-dose">
          <span>{type.name}</span>
          <span className="naptap-medicine-ago">{last}</span>
        </p>
      ) : null}
      {type.timed ? (
        <LogButton
          className="naptap-button naptap-button-primary naptap-panel-wide"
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
            className="naptap-button naptap-button-primary naptap-panel-wide"
            data-testid="sky-custom-confirm"
            onClick={() => onRepeat(type.id)}
          >
            {fill(t(locale, "action.repeatNamed"), { name: type.name })}
          </LogButton>
          <button
            type="button"
            className="naptap-form-link"
            onClick={() => onOpenLogger(newOrEdit({ kind: "custom", typeId: type.id }))}
          >
            {t(locale, "action.otherEvent")}
          </button>
        </>
      )}
      {/* Running, it opens the running entry; stopped, one to type in or start, like Sono. */}
      {type.timed ? (
        <button
          type="button"
          className="naptap-form-link"
          onClick={() =>
            onOpenLogger(newOrEdit({ kind: "custom", typeId: type.id }, running?.id ?? null))
          }
        >
          {t(locale, "action.fullForm")}
        </button>
      ) : null}
    </div>
  );
}
