export const DISMISSED_KEY = "naptap.reminders.dismissed.v1";

/** At most one entry per reminder target, so a cap only guards against malformed storage. */
const MAX_ENTRIES = 200;

export type DismissedMap = ReadonlyMap<string, number>;

export const EMPTY_DISMISSED: DismissedMap = new Map();

/**
 * Whether this exact due occurrence was dismissed on this phone. Comparing with `===` hides the
 * card row until the next due instant (or an earlier one revealed after editing/deleting the latest
 * entry), without re-surfacing an overdue "after the last one" row on a timer.
 */
export function isDismissed(dismissed: DismissedMap, key: string, dueAtMs: number): boolean {
  return dismissed.get(key) === dueAtMs;
}

export function parseDismissed(raw: string | null): Map<string, number> {
  const map = new Map<string, number>();
  if (!raw) return map;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    for (const entry of parsed) {
      if (map.size >= MAX_ENTRIES) break;
      if (
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === "string" &&
        typeof entry[1] === "number" &&
        Number.isFinite(entry[1]) &&
        entry[1] >= 0
      ) {
        map.set(entry[0], entry[1]);
      }
    }
  } catch {
    return new Map();
  }
  return map;
}

export function serializeDismissed(dismissed: DismissedMap): string {
  return JSON.stringify([...dismissed.entries()]);
}
