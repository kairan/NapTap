import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "./activity-glyph";
import { colorClass } from "./event-color.ts";
import { t } from "@/naptap/i18n.ts";
import type { ActivityKind, EventType, Locale } from "@/naptap/domain/types.ts";
import { newOrEdit, type LoggerRoute } from "@/naptap/logger/logger-route.ts";
import { useModalFocus } from "./use-modal-focus.ts";

/** What a kind's tile reads. Sono and Amamentação take the short name of their circle on Hoje. */
export function addTileLabel(locale: Locale, kind: ActivityKind): string {
  return t(locale, kind === "sleep" || kind === "breast" ? `orb.${kind}` : `${kind}.title`);
}

/**
 * The + button of Hoje and Dia and the sheet it opens, to log something by hand. The screen holds
 * `open` and puts `is-open-sheet` on its root, which hides the tab bar.
 */
export function AddSheet({
  locale,
  eventTypes,
  open,
  setOpen,
  onOpenLogger,
}: {
  locale: Locale;
  eventTypes: EventType[];
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  onOpenLogger: (target: LoggerRoute) => void;
}) {
  const fabRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // The add sheet is a modal: focus stays inside it and goes back to the + that opened it,
  // and Escape closes it.
  useModalFocus(sheetRef, open, fabRef);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  function openKind(kind: ActivityKind) {
    onOpenLogger(newOrEdit({ kind }));
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        ref={fabRef}
        className="naptap-fab"
        aria-label={t(locale, "journal.add")}
        aria-expanded={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <svg viewBox="0 0 24 24" className="naptap-fab-icon" aria-hidden="true">
          <path
            d="M12 5v14M5 12h14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {open ? (
        <>
          <div className="naptap-sheet-bg" data-modal-scrim onClick={() => setOpen(false)} />
          <div
            className="naptap-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t(locale, "journal.add")}
            ref={sheetRef}
          >
            <div className="naptap-grab" />
            <h2>{t(locale, "journal.add")}</h2>
            <div className="naptap-add-grid" lang={locale}>
              {(["sleep", "breast", "diaper", "medicine", "health"] as const).map((kind) => {
                const label = addTileLabel(locale, kind);
                return (
                  <LogButton
                    key={kind}
                    className={`naptap-add-card naptap-kind-${kind}`}
                    aria-label={label}
                    data-action={`open-form-${kind}`}
                    onClick={() => openKind(kind)}
                  >
                    <span className="naptap-add-card-icon">
                      <ActivityGlyph kind={kind} size="row" />
                    </span>
                    <span>{label}</span>
                  </LogButton>
                );
              })}
              {eventTypes.map((type) => (
                <LogButton
                  key={type.id}
                  className={`naptap-add-card naptap-kind-custom${colorClass(type)}`}
                  onClick={() => {
                    onOpenLogger(newOrEdit({ kind: "custom", typeId: type.id }));
                    setOpen(false);
                  }}
                >
                  <span className="naptap-add-card-icon">
                    <ActivityGlyph kind="custom" icon={type.icon} size="row" />
                  </span>
                  <span>{type.name}</span>
                </LogButton>
              ))}
              <LogButton
                className="naptap-add-card naptap-kind-custom"
                onClick={() => {
                  onOpenLogger({ mode: "new-type" });
                  setOpen(false);
                }}
              >
                <span className="naptap-add-card-icon">
                  <ActivityGlyph kind="custom" icon="star" size="row" />
                </span>
                <span>{t(locale, "eventType.new")}</span>
              </LogButton>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
