import { parseDaybook } from "@/daybook/storage/storage.ts";
import type { DaybookState } from "@/daybook/domain/types.ts";

/**
 * The phone's log after restoring `body`: the baby profile, event types and entries come
 * from the backup, read through the same repairing parser as `loadDaybook`. Language and
 * sky are settings of this device and stay as they are (ADR 0001, section 3). Null when
 * the backup cannot be read, so nothing changes.
 */
export function restoreInto(current: DaybookState, body: string): DaybookState | null {
  let parsed: ReturnType<typeof parseDaybook>;
  try {
    parsed = parseDaybook(JSON.parse(body));
  } catch {
    return null;
  }
  if (!parsed) return null;
  return {
    ...current,
    baby: parsed.baby,
    eventTypes: parsed.eventTypes,
    entries: parsed.entries,
  };
}
