"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useModalFocus } from "./use-modal-focus.ts";

/**
 * A bottom sheet of choices (the icons, the colours of an event type). A tap on a choice is
 * the answer, so the caller closes it there; Escape and a tap on the dimmed page close it
 * with nothing changed. Drawn at the root of the sky, like ConfirmSheet.
 */
export function PickerSheet({
  name,
  title,
  onClose,
  children,
}: {
  name: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = `sky-pick-${name}-title`;
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, true);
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
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </>,
    document.querySelector(".sky") ?? document.body,
  );
}
