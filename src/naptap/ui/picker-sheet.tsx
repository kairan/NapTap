"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useModalFocus } from "./use-modal-focus.ts";

/**
 * A bottom sheet of choices (the icons, the colours of an event type). A tap on a choice is
 * the answer, so the caller closes it there; Escape and a tap on the dimmed page close it
 * with nothing changed. Drawn at the root of the sky, like ConfirmSheet.
 *
 * Wheels have no such tap, so their sheet passes `done`, the name of a button that closes it. It
 * sits beside the title, not at the foot: there a double tap would land on the page's Parar or
 * Guardar once the sheet is gone.
 */
export function PickerSheet({
  name,
  title,
  done,
  returnFocus,
  onClose,
  children,
}: {
  name: string;
  title: string;
  done?: string;
  /** Where focus goes on close, when what opened the sheet cannot take it back. */
  returnFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = `sky-pick-${name}-title`;
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, true, returnFocus);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // The edit page under the sheet listens on window and reads Escape as Back. This
      // Escape answers the sheet only, so it stops here, on document, before window.
      event.stopPropagation();
      closeRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return createPortal(
    <>
      <div className="naptap-sheet-bg naptap-confirm-bg" data-modal-scrim aria-hidden="true" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-action={`${name}-sheet`}
        className="naptap-sheet naptap-confirm-sheet naptap-pick-sheet"
      >
        <div className="naptap-grab" />
        {done ? (
          <header className="naptap-pick-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="naptap-button naptap-button-primary" data-action={`${name}-done`} onClick={onClose}>
              {done}
            </button>
          </header>
        ) : (
          <h2 id={titleId}>{title}</h2>
        )}
        {children}
      </div>
    </>,
    document.querySelector(".sky") ?? document.body,
  );
}
