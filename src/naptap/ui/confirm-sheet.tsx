"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useModalFocus } from "./use-modal-focus.ts";

/**
 * A question the parent answers before something that cannot be undone, as a bottom sheet in
 * the app instead of the browser's own alert. It is drawn at the root of the sky, because a
 * sheet is positioned against it and a screen that scrolls or animates would move it.
 *
 * Focus lands on the first button. The strong one (primary) is the first, the safe answer, unless
 * `strong` is "confirm" (Guardar in "Alterações por guardar"). Escape and a tap on the dimmed page
 * answer "no", or `onDismiss` when "no" is itself an action (Descartar loses the edits).
 *
 * A sheet covers the shell's save-failed notice, so `problem` is required: a sheet that stays open
 * on a failure says it here, and a caller that closes first passes null and says where it shows.
 */
export function ConfirmSheet({
  name,
  title,
  cancel,
  confirm,
  busy = false,
  problem,
  strong = "cancel",
  actions,
  onCancel,
  onConfirm,
  onDismiss,
}: {
  name: string;
  title: string;
  cancel: string;
  confirm: string;
  /** Another action is running: the confirm button waits, so a tap is never swallowed. */
  busy?: boolean;
  problem: string | null;
  /** Which answer is the primary button; the other is secondary. */
  strong?: "cancel" | "confirm";
  /** The buttons' data-action names, when they are not `<name>-cancel` and `<name>-ok`. */
  actions?: { cancel: string; confirm: string };
  onCancel: () => void;
  onConfirm: () => void;
  /** Escape and a tap on the dimmed page; `onCancel` when not given. */
  onDismiss?: () => void;
}) {
  const titleId = `sky-confirm-${name}-title`;
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, true);
  const dismiss = onDismiss ?? onCancel;
  // The latest dismiss, so the listener below is added once and not at every render.
  const cancelRef = useRef(dismiss);
  useEffect(() => {
    cancelRef.current = dismiss;
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // A page under the sheet may read Escape on window as Back (EditFrame). This Escape
      // answers the sheet only, so it stops here, on document, before window.
      event.stopPropagation();
      cancelRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return createPortal(
    <>
      <div className="naptap-sheet-bg naptap-confirm-bg" data-modal-scrim aria-hidden="true" onClick={dismiss} />
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-action={`${name}-confirm`}
        className="naptap-sheet naptap-confirm-sheet"
      >
        <div className="naptap-grab" />
        <h2 id={titleId}>{title}</h2>
        {problem ? (
          <p role="alert" className="naptap-edit-problem">
            {problem}
          </p>
        ) : null}
        <div className="naptap-edit-confirm-acts">
          <button
            type="button"
            className={strong === "cancel" ? "naptap-button naptap-button-primary" : "naptap-button"}
            data-action={actions?.cancel ?? `${name}-cancel`}
            onClick={onCancel}
          >
            {cancel}
          </button>
          <button
            type="button"
            className={strong === "confirm" ? "naptap-button naptap-button-primary" : "naptap-button"}
            data-action={actions?.confirm ?? `${name}-ok`}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirm}
          </button>
        </div>
      </div>
    </>,
    document.querySelector(".sky") ?? document.body,
  );
}
