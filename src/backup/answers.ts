import type { LogState } from "@/naptap/domain/types.ts";
import { clearLog, newRecord, phoneHasLog, type LinkPlan } from "./link.ts";
import type { BackupRecord } from "./record.ts";
import { restoreInto } from "./restore.ts";
import type { GetResult } from "./upload.ts";

// What the parent's answers to the question after sign-in decide, apart from locks, storage
// and screens (ADR 0001, section 6). The hook reads, calls these, and writes what they return.

/**
 * An answer is good only while the stored record is still the one the question was asked
 * against: another tab can have linked, restored, kept or signed into another account since.
 * Both sides are the record's stored text (null: none).
 */
export function answerStands(askedAgainst: string | null, stored: string | null): boolean {
  return askedAgainst === stored;
}

/** Copy: linked with no hash, so the first upload sends the phone's log. */
export function copyRecord(accountId: string): BackupRecord {
  return newRecord(accountId, null);
}

/** Start empty: linked with the cleared log's hash, so the old log is never uploaded. */
export function startEmptyRecord(accountId: string, cleared: LogState): BackupRecord {
  return newRecord(accountId, cleared);
}

/** The log Start empty leaves on the phone. */
export const emptiedLog = clearLog;

export type KeepAnswer =
  | { kind: "failed" }
  // Another phone uploaded since the screen was put: replacing the copy now would drop a
  // version the parent never saw (ADR 0001, section 6). Nothing is written; the screen asks
  // again about the copy as it is now.
  | { kind: "ask-again"; plan: Extract<LinkPlan, { kind: "choose" }> }
  | { kind: "write"; record: BackupRecord };

/**
 * The cloud copy's version the screen describes. An offer to restore turns into the choice
 * screen once the parent logs something, so it answers for Keep as much as a choice does.
 */
export function askedVersionOf(plan: LinkPlan | null): number {
  return plan?.kind === "choose" || plan?.kind === "offer-restore" ? plan.version : 0;
}

/**
 * Keep: what to do once the cloud copy has been read again. `askedVersion` is the version the
 * choice screen described.
 */
export function keepAnswer(accountId: string, askedVersion: number, server: GetResult): KeepAnswer {
  if (server.kind !== "ok" && server.kind !== "none") return { kind: "failed" };
  const version = server.kind === "ok" ? server.version : 0;
  if (version !== askedVersion) {
    return { kind: "ask-again", plan: { kind: "choose", server: server.kind === "ok" ? server.summary : null, version } };
  }
  // Linked at the cloud copy's current version, so the next upload replaces it.
  return { kind: "write", record: newRecord(accountId, null, version) };
}

export type RestoreStep =
  // The phone has a log and the restore was only offered to an empty phone.
  | { kind: "phone-has-log" }
  | { kind: "restored"; next: LogState }
  // The cloud copy cannot be read.
  | { kind: "unreadable" };

/** The recipe of a restore: what the log becomes, from the log `commit` starts from. */
export function restoreStep(current: LogState, body: string, onlyIfEmpty: boolean): RestoreStep {
  if (onlyIfEmpty && phoneHasLog(current)) return { kind: "phone-has-log" };
  const next = restoreInto(current, body);
  return next ? { kind: "restored", next } : { kind: "unreadable" };
}

export type RestoreOutcome = "restored" | "phone-has-log" | "failed";

/** How a restore ended, from the step its recipe took and whether `commit` saved the log. */
export function restoreOutcome(step: RestoreStep | null, saved: boolean): RestoreOutcome {
  if (step?.kind === "phone-has-log") return "phone-has-log";
  return step?.kind === "restored" && saved ? "restored" : "failed";
}

export type AfterRestore =
  | { kind: "done" }
  // The parent logged something while the copy was on its way: theirs to choose.
  | { kind: "choose"; plan: Extract<LinkPlan, { kind: "choose" }> }
  | { kind: "failed" };

/** What the screen does next, from how a restore ended and the cloud copy it read. */
export function afterRestore(
  outcome: RestoreOutcome,
  server: Extract<GetResult, { kind: "ok" }>,
): AfterRestore {
  if (outcome === "restored") return { kind: "done" };
  if (outcome === "phone-has-log") return { kind: "choose", plan: { kind: "choose", server: server.summary, version: server.version } };
  return { kind: "failed" };
}

/** The record a sign-in plan links the phone with at once, or null when it waits for an answer. */
export function recordForPlan(
  accountId: string,
  state: LogState,
  plan: LinkPlan,
  nowIso: string,
): BackupRecord | null {
  if (plan.kind === "link-empty") return newRecord(accountId, state);
  if (plan.kind === "link-same") return newRecord(accountId, state, plan.version, nowIso);
  return null;
}
