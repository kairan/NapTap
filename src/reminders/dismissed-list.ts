export const DISMISSED_KEY = "naptap.reminders.dismissed.v1";
export const DISMISSED_KEEP_MS = 48 * 60 * 60_000;

export type DismissedEntry = {
  dueAtMs: number;
  dismissedAtMs: number;
};

export type DismissedMap = ReadonlyMap<string, DismissedEntry>;

export const EMPTY_DISMISSED: DismissedMap = new Map();

/**
 * Whether this exact due occurrence was dismissed within the retention window. Comparing with `===`
 * ensures a newer occurrence — or an earlier one revealed after deleting/editing the latest entry —
 * appears fresh, and checking `dismissedAtMs` keeps open tabs aligned with a reload.
 */
export function isDismissed(
  dismissed: DismissedMap,
  key: string,
  dueAtMs: number,
  nowMs: number,
): boolean {
  const seen = dismissed.get(key);
  return (
    seen !== undefined &&
    seen.dueAtMs === dueAtMs &&
    nowMs - seen.dismissedAtMs <= DISMISSED_KEEP_MS
  );
}

export function pruneDismissed(dismissed: DismissedMap, nowMs: number): Map<string, DismissedEntry> {
  const next = new Map<string, DismissedEntry>();
  for (const [key, entry] of dismissed) {
    if (nowMs - entry.dismissedAtMs <= DISMISSED_KEEP_MS) {
      next.set(key, entry);
    }
  }
  return next;
}

export function parseDismissed(raw: string | null, nowMs: number): Map<string, DismissedEntry> {
  const map = new Map<string, DismissedEntry>();
  if (!raw) return map;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    for (const entry of parsed) {
      if (
        Array.isArray(entry) &&
        entry.length === 3 &&
        typeof entry[0] === "string" &&
        typeof entry[1] === "number" &&
        Number.isFinite(entry[1]) &&
        typeof entry[2] === "number" &&
        Number.isFinite(entry[2]) &&
        entry[2] >= 0 &&
        nowMs - entry[2] <= DISMISSED_KEEP_MS
      ) {
        map.set(entry[0], { dueAtMs: entry[1], dismissedAtMs: entry[2] });
      }
    }
  } catch {
    return new Map();
  }
  return map;
}

export function serializeDismissed(dismissed: DismissedMap): string {
  return JSON.stringify(
    [...dismissed.entries()].map(([key, entry]) => [key, entry.dueAtMs, entry.dismissedAtMs]),
  );
}
