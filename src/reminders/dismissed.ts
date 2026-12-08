"use client";

import { useCallback, useEffect, useState } from "react";

const DISMISSED_KEY = "naptap.reminders.dismissed.v1";
const KEEP_MS = 48 * 60 * 60_000;

/**
 * Whether a due reminder occurrence has already been dismissed on this phone. Keyed by targetKey
 * and the due timestamp: any strictly newer due instant shows up fresh.
 */
export function isDismissed(
  dismissed: ReadonlyMap<string, number>,
  key: string,
  dueAtMs: number,
): boolean {
  const seen = dismissed.get(key);
  return seen !== undefined && seen >= dueAtMs;
}

export function parseDismissed(raw: string | null, nowMs: number): Map<string, number> {
  const map = new Map<string, number>();
  if (!raw) return map;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    for (const entry of parsed) {
      if (
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === "string" &&
        typeof entry[1] === "number" &&
        Number.isFinite(entry[1]) &&
        nowMs - entry[1] <= KEEP_MS
      ) {
        map.set(entry[0], entry[1]);
      }
    }
  } catch {
    return new Map();
  }
  return map;
}

export function loadDismissed(nowMs: number): Map<string, number> {
  try {
    return parseDismissed(window.localStorage.getItem(DISMISSED_KEY), nowMs);
  } catch {
    return new Map();
  }
}

function saveDismissed(dismissed: ReadonlyMap<string, number>): void {
  try {
    if (dismissed.size === 0) window.localStorage.removeItem(DISMISSED_KEY);
    else window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissed.entries()]));
  } catch {
    // Private mode or full storage: dismissing still hides it for this session.
  }
}

/**
 * Dismissed due reminders on this phone (never synced to the log). Follows other tabs through
 * storage events.
 */
export function useDismissedReminders(nowMs: number): [ReadonlyMap<string, number>, (key: string, dueAtMs: number) => void] {
  const [dismissed, setDismissed] = useState<ReadonlyMap<string, number>>(() => loadDismissed(nowMs));

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === DISMISSED_KEY) {
        setDismissed(loadDismissed(Date.now()));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const dismiss = useCallback((key: string, dueAtMs: number) => {
    setDismissed((current) => {
      const next = new Map(current);
      const prev = next.get(key);
      if (prev !== undefined && prev >= dueAtMs) return current;
      next.set(key, dueAtMs);
      saveDismissed(next);
      return next;
    });
  }, []);

  return [dismissed, dismiss];
}
