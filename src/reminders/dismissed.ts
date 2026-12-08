"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DISMISSED_KEY,
  parseDismissed,
  pruneDismissed,
  serializeDismissed,
  type DismissedEntry,
  type DismissedMap,
} from "./dismissed-list.ts";

function readStoredDismissed(nowMs: number): Map<string, DismissedEntry> | null {
  try {
    return parseDismissed(window.localStorage.getItem(DISMISSED_KEY), nowMs);
  } catch {
    return null;
  }
}

export function loadDismissed(nowMs: number): Map<string, DismissedEntry> {
  return readStoredDismissed(nowMs) ?? new Map();
}

function saveDismissed(dismissed: DismissedMap): void {
  try {
    if (dismissed.size === 0) window.localStorage.removeItem(DISMISSED_KEY);
    else window.localStorage.setItem(DISMISSED_KEY, serializeDismissed(dismissed));
  } catch {
    // Private mode or full storage: dismissing still hides it for this session.
  }
}

/**
 * Dismissed due reminders on this phone (never synced to the log). Starts from stored state at
 * write time and follows other tabs through storage, pageshow and visibilitychange events.
 */
export function useDismissedReminders(
  nowMs: number,
): [DismissedMap, (key: string, dueAtMs: number) => void] {
  const [dismissed, setDismissed] = useState<DismissedMap>(() => loadDismissed(nowMs));
  const fallbackRef = useRef<DismissedMap>(dismissed);

  useEffect(() => {
    const syncFromStorage = () => {
      const stored = readStoredDismissed(Date.now());
      if (stored === null) return;
      fallbackRef.current = stored;
      setDismissed(stored);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === DISMISSED_KEY) syncFromStorage();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) syncFromStorage();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncFromStorage();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const dismiss = useCallback((key: string, dueAtMs: number) => {
    const now = Date.now();
    // Re-read storage at write time so a tab back from bfcache keeps other tabs' dismissals.
    const base = readStoredDismissed(now) ?? pruneDismissed(fallbackRef.current, now);
    base.set(key, { dueAtMs, dismissedAtMs: now });
    saveDismissed(base);
    fallbackRef.current = base;
    setDismissed(base);
  }, []);

  return [dismissed, dismiss];
}
