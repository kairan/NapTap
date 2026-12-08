import { remindersForTypes } from "@/naptap/domain/reminders.ts";
import { parseLog } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";

/**
 * The phone's log after restoring `body`: the event types, entries and routine figures come from
 * the backup, read through the same repairing parser as `loadLog`. A backup with no `routine` had
 * no changed figures (or predates ADR 0010), so the phone's routine goes back to the reference. Language, sky and the baby's name and
 * birth date are this device's and stay as they are (ADR 0001, section 3; ADR 0008), and so do the
 * reminders (ADR 0012), less those of a custom type the backup does not have. A backup
 * made before ADR 0008 still carries a baby: it is read and left unused. Null when the backup
 * cannot be read, so nothing changes.
 */
export function restoreInto(current: LogState, body: string): LogState | null {
  let parsed: ReturnType<typeof parseLog>;
  try {
    parsed = parseLog(JSON.parse(body));
  } catch {
    return null;
  }
  if (!parsed) return null;
  return {
    ...current,
    eventTypes: parsed.eventTypes,
    entries: parsed.entries,
    routine: parsed.routine,
    reminders: remindersForTypes(current.reminders, parsed.eventTypes),
  };
}
