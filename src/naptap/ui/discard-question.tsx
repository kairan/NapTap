"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "@/naptap/i18n.ts";
import { closeLogger } from "@/naptap/logger/logger-close.ts";
import type { Locale } from "@/naptap/domain/types.ts";

/**
 * Whether closing a sheet asks first. The same order as a logger page (`closeLogger`): a close
 * while the question shows goes back to the form, a close with changes asks, and one without
 * closes. The sheet's Dialog calls `closeRef.current` for the X, Escape and a tap outside.
 */
export function useCloseGuard(
  dirty: boolean,
  onClose: () => void,
  closeRef: { current: () => void },
) {
  const [asking, setAsking] = useState(false);
  function requestClose() {
    closeLogger({
      confirms: [{ open: asking, dismiss: () => setAsking(false) }],
      dirty,
      askDiscard: () => setAsking(true),
      close: onClose,
    });
  }
  // The latest close, so the Dialog never runs one that read an older draft. A layout effect,
  // so it is in place before the browser can deliver the next Escape or tap.
  useLayoutEffect(() => {
    closeRef.current = requestClose;
  });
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
