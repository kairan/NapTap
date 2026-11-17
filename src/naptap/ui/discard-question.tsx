"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "@/naptap/i18n.ts";
import { backStep } from "@/naptap/logger/logger-close.ts";
import type { Locale } from "@/naptap/domain/types.ts";

// The X turns into the question and a second close turns it back, so the bounce of a double tap
// (or a held Escape) would undo the first. A close this soon after the question opened is that
// bounce and is ignored, as on a timer circle (AGENTS.md, "A control that flips in place").
export const QUESTION_TAP_WINDOW_MS = 600;

/**
 * Whether closing a sheet asks first. The same order as a logger page (`closeLogger`): a close
 * while the question shows goes back to the form, a close with changes asks, and one without
 * closes. The sheet's Dialog calls `closeRef.current` for the X, Escape and a tap outside.
 */
export function useCloseGuard(
  dirty: boolean,
  onClose: () => void,
  closeRef: { current: (event?: Event) => void },
) {
  const [asking, setAsking] = useState(false);
  // When the question last opened or went away: both are flips of the same X.
  const flippedAt = useRef<number | null>(null);
  // Where focus was when the question opened, to go back to with the form. Only when the form
  // stays (going back, or a Guardar that did not close): a Descartar or a Guardar that closes the
  // sheet must not focus a field that is leaving.
  const returnTo = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef(false);

  function ask() {
    flippedAt.current = Date.now();
    const active = document.activeElement;
    returnTo.current = active && "focus" in active ? (active as HTMLElement) : null;
    setAsking(true);
  }

  function goBack() {
    flippedAt.current = Date.now();
    restoreFocus.current = true;
    setAsking(false);
  }

  function requestClose(event?: Event) {
    if (event && "repeat" in event && (event as KeyboardEvent).repeat) return;
    if (flippedAt.current !== null) {
      const since = Date.now() - flippedAt.current;
      if (since >= 0 && since < QUESTION_TAP_WINDOW_MS) return;
    }
    switch (backStep(asking ? "discard" : null, dirty)) {
      case "dismiss":
        return goBack();
      case "ask-discard":
        return ask();
      case "close":
        return onClose();
    }
  }

  // The latest close, so the Dialog never runs one that read an older draft. A layout effect,
  // so it is in place before the browser can deliver the next Escape or tap.
  useLayoutEffect(() => {
    closeRef.current = requestClose;
  });

  useEffect(() => {
    if (asking || !restoreFocus.current) return;
    restoreFocus.current = false;
    if (returnTo.current?.isConnected) returnTo.current.focus();
  }, [asking]);

  /** The question goes; with `formStays`, focus goes back where it was, as on the way back. */
  function stopAsking(formStays = false) {
    if (formStays) restoreFocus.current = true;
    setAsking(false);
  }

  return { asking, stopAsking };
}

/**
 * The discard question inside a sheet. It takes the form's place instead of opening over it:
 * a sheet scrolls and keeps focus inside itself, so a second layer on top would fight both.
 * The form stays mounted (hidden), so going back keeps every change.
 */
export function DiscardQuestion({
  locale,
  onDiscard,
  onSave,
}: {
  locale: Locale;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, []);
  return (
    <div
      role="alertdialog"
      aria-labelledby="sky-discard-title"
      className="naptap-discard"
      data-action="discard-confirm"
    >
      <h3 id="sky-discard-title">{t(locale, "discard.title")}</h3>
      <div className="naptap-edit-confirm-acts">
        <button
          ref={first}
          type="button"
          className="naptap-button"
          data-action="discard-leave"
          onClick={onDiscard}
        >
          {t(locale, "discard.discard")}
        </button>
        <button
          type="button"
          className="naptap-button naptap-button-primary"
          data-action="discard-save"
          onClick={onSave}
        >
          {t(locale, "discard.save")}
        </button>
      </div>
    </div>
  );
}
