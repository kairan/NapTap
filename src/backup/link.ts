import { daybookHasUserData } from "../daybook/dev-sample.ts";
import { emptyState } from "../daybook/storage.ts";
import type { DaybookState } from "../daybook/types.ts";
import type { BackupRecord } from "./record.ts";
import { hashState } from "./snapshot.ts";
import type { GetResult } from "./upload.ts";

export type LinkPlan =
  // The server has no backup and the phone has no log: link now.
  | { kind: "link-empty" }
  // The server has no backup and the phone has a log: ask Copy or Start empty.
  | { kind: "ask-copy" }
  // The server has a backup: the parent restores or chooses (ADR 0001, section 6).
  | { kind: "server-has-backup" };

/** What to do right after signing in, from what the server holds. */
export function planLink(state: DaybookState, server: GetResult): LinkPlan | null {
  if (server.kind === "failed" || server.kind === "unauthorized") return null;
  if (server.kind === "ok") return { kind: "server-has-backup" };
  return daybookHasUserData(state) ? { kind: "ask-copy" } : { kind: "link-empty" };
}

/** A phone is linked to an account the moment it holds a record for it. */
export function newRecord(
  accountId: string,
  state: DaybookState | null,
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

/** Start empty: the baby, types and entries go; this phone keeps its language and sky. */
export function clearLog(state: DaybookState): DaybookState {
  return { ...emptyState(), locale: state.locale, skyTheme: state.skyTheme };
}
