"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DISMISSED_KEY,
  parseDismissed,
  serializeDismissed,
  type DismissedMap,
} from "./dismissed-list.ts";

function readStoredDismissed(): Map<string, number> | null {
  try {
    return parseDismissed(window.localStorage.getItem(DISMISSED_KEY));
  } catch {
    return null;
  }
}

export function loadDismissed(): Map<string, number> {
  return readStoredDismissed() ?? new Map();
}

function saveDismissed(dismissed: DismissedMap): boolean {
  try {
    if (dismissed.size === 0) window.localStorage.removeItem(DISMISSED_KEY);
    else window.localStorage.setItem(DISMISSED_KEY, serializeDismissed(dismissed));
    return true;
  } catch {
    // Private mode or full storage: dismissing still hides it for this session.
    return false;
  }
}

/**
 * Dismissed due reminders on this phone (never synced to the log). Starts from stored state at
 * write time and follows other tabs through storage, pageshow and visibilitychange events.
 * Dismissing stays synchronous (no `await` between read and write, no Web Lock) so the row hides
 * immediately; the cross-tab race window is a single tick on low-stakes phone-only UI state.
 */
export function useDismissedReminders(): [DismissedMap, (key: string, dueAtMs: number) => void] {
  const [dismissed, setDismissed] = useState<DismissedMap>(() => loadDismissed());
  const fallbackRef = useRef<DismissedMap>(dismissed);
  // Dismissals made in this session when localStorage.setItem failed (e.g. full quota while
  // getItem still succeeds), merged on top of storage reads so visibilitychange does not drop them.
  const unsavedRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const syncFromStorage = () => {
      const stored = readStoredDismissed();
      if (stored === null) return;
      for (const [key, dueAtMs] of unsavedRef.current) {
        if (stored.get(key) === dueAtMs) unsavedRef.current.delete(key);
        else stored.set(key, dueAtMs);
      }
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
    // Re-read storage at write time so a tab back from bfcache keeps other tabs' dismissals.
    const base = readStoredDismissed() ?? new Map(fallbackRef.current);
    for (const [unsavedKey, unsavedDue] of unsavedRef.current) {
      base.set(unsavedKey, unsavedDue);
    }
    base.set(key, dueAtMs);
    if (saveDismissed(base)) {
      unsavedRef.current.clear();
    } else {
      unsavedRef.current.set(key, dueAtMs);
    }
    fallbackRef.current = base;
    setDismissed(base);
  }, []);

  return [dismissed, dismiss];
}
