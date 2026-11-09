"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "@/naptap/i18n.ts";
import { closeLogger } from "@/naptap/logger/logger-close.ts";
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
  const askedAt = useRef(0);
  // Where focus was when the question opened, to go back to with the form.
  const returnTo = useRef<HTMLElement | null>(null);
  const wasAsking = useRef(false);

  function ask() {
    askedAt.current = Date.now();
    const active = document.activeElement;
    returnTo.current = active && "focus" in active ? (active as HTMLElement) : null;
    setAsking(true);
  }

  function requestClose(event?: Event) {
    if (event && "repeat" in event && (event as KeyboardEvent).repeat) return;
    const sinceAsked = Date.now() - askedAt.current;
    if (asking && sinceAsked >= 0 && sinceAsked < QUESTION_TAP_WINDOW_MS) return;
    closeLogger({
      confirms: [{ open: asking, dismiss: () => setAsking(false) }],
      dirty,
      askDiscard: ask,
      close: onClose,
    });
  }

  // The latest close, so the Dialog never runs one that read an older draft. A layout effect,
  // so it is in place before the browser can deliver the next Escape or tap.
  useLayoutEffect(() => {
    closeRef.current = requestClose;
  });

  useEffect(() => {
    if (wasAsking.current && !asking && returnTo.current?.isConnected) returnTo.current.focus();
    wasAsking.current = asking;
  }, [asking]);

  return { asking, stopAsking: () => setAsking(false) };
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
      className="sky-discard"
      data-action="discard-confirm"
    >
      <h3 id="sky-discard-title">{t(locale, "discard.title")}</h3>
      <div className="sky-ed-confirm-acts">
        <button
          ref={first}
          type="button"
          className="sky-btn"
          data-action="discard-leave"
          onClick={onDiscard}
        >
          {t(locale, "discard.discard")}
        </button>
        <button
          type="button"
          className="sky-btn sky-btn-pri"
          data-action="discard-save"
          onClick={onSave}
        >
          {t(locale, "discard.save")}
        </button>
      </div>
    </div>
  );
}
