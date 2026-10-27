"use client";

import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { useMotionPrefs } from "./prefs.tsx";

/** How long the saved burst stays on the orb after the log has already been written. */
export const CONFIRM_MS = 420;

export function useConfirmFlash(): [string | null, (key: string) => void] {
  const [key, setKey] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  function flash(next: string) {
    setKey(next);
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setKey(null);
      timer.current = null;
    }, CONFIRM_MS);
  }

  return [key, flash];
}

/**
 * A silent check-burst. No copy — Início must not grow a "Registado" toast.
 * Decorative only: the new row in the list is the accessible confirmation.
 */
export function ConfirmPop({ show }: { show: boolean }) {
  const { reduced, springs } = useMotionPrefs();
  const visible = show && !reduced;
  return (
    <m.span
      className="log-confirm"
      data-testid="log-confirm"
      data-show={visible ? "" : undefined}
      aria-hidden="true"
      initial={false}
      animate={visible ? { scale: 1, opacity: 1 } : { scale: 0.45, opacity: 0 }}
      transition={reduced ? { duration: 0 } : springs.pop}
    >
      <svg viewBox="0 0 24 24" width={14} height={14}>
        <path
          d="M6.2 12.4 L10.2 16.2 L17.8 7.8"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </m.span>
  );
}
