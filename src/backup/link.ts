import { remindersForTypes } from "@/naptap/domain/reminders.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import type { BackupRecord } from "./record.ts";
import { hashState, type SnapshotSummary } from "./snapshot.ts";
import type { GetResult } from "./upload.ts";

/**
 * The phone has something a restore would replace: entries, event types or the parent's routine
 * figures (ADR 0010). The baby's name and birth date are not in the cloud copy (ADR 0008), so a
 * restore does not touch them.
 */
export function phoneHasLog(state: LogState): boolean {
  return state.entries.length > 0 || state.eventTypes.length > 0 || state.routine.length > 0;
}

export type LinkPlan =
  // The server has no backup and the phone has no log: link now.
  | { kind: "link-empty" }
  // The server's backup is the phone's log already: link to its version.
  | { kind: "link-same"; version: number }
  // The server has no backup and the phone has a log: ask Copy or Start empty.
  | { kind: "ask-copy" }
  // The phone is empty and the server has a backup: offer Restore (a new phone). Once the parent
  // logs something it is shown as the choice, so it keeps the version it describes too.
  | { kind: "offer-restore"; server: SnapshotSummary; version: number }
  // Both have a log and they do not share a lineage: the parent chooses. Also the
  // answer to a 409 or an unsettled upload, where `server` may be unknown. `version` is the
  // cloud copy's version the screen describes (0: none or unknown), so Keep can tell that the
  // copy has moved since the parent read it.
  | { kind: "choose"; server: SnapshotSummary | null; version: number };

/** What to do right after signing in, from what the server holds (ADR 0001, section 6). */
export function planLink(state: LogState, server: GetResult): LinkPlan | null {
  if (server.kind === "failed" || server.kind === "unauthorized") return null;
  if (server.kind === "none") {
    return phoneHasLog(state) ? { kind: "ask-copy" } : { kind: "link-empty" };
  }
  if (server.hash === hashState(state)) return { kind: "link-same", version: server.version };
  if (!phoneHasLog(state)) return { kind: "offer-restore", server: server.summary, version: server.version };
  return { kind: "choose", server: server.summary, version: server.version };
}

/** A phone is linked to an account the moment it holds a record for it. */
export function newRecord(
  accountId: string,
  state: LogState | null,
  version = 0,
  uploadedAt: string | null = null,
): BackupRecord {
  return {
    accountId,
    version,
    uploadedHash: state ? hashState(state) : null,
    pending: null,
    uploadedAt,
  };
}

/** The record to start from: a different account's record is discarded, never reused. */
export function recordForSession(record: BackupRecord | null, accountId: string): BackupRecord | null {
  return record && record.accountId === accountId ? record : null;
}

/**
 * Start empty: what the cloud copy holds goes (types, entries, routine figures); this phone keeps
 * its language, sky, baby and the reminders of the built-in kinds, which the copy never holds.
 */
export function clearLog(state: LogState): LogState {
  return {
    ...emptyState(),
    locale: state.locale,
    skyTheme: state.skyTheme,
    baby: state.baby,
    reminders: remindersForTypes(state.reminders, []),
  };
}
