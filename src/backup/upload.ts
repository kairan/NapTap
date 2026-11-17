import { loadLog } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import { storedRecordForm, type BackupRecord } from "./record.ts";
import { hashState, snapshotJson, snapshotOf, type SnapshotSummary } from "./snapshot.ts";

export type PutResult =
  | { kind: "ok"; version: number }
  | { kind: "conflict"; version: number; hash: string; summary: SnapshotSummary }
  | { kind: "unauthorized" }
  | { kind: "failed" };

export type GetResult =
  | { kind: "ok"; version: number; hash: string; body: string; summary: SnapshotSummary }
  | { kind: "none" }
  | { kind: "unauthorized" }
  | { kind: "failed" };

/**
 * Every call names the account the phone is linked to. The session cookie can change under a
 * tab (another tab signs out and into another account), and the server answers "unauthorized"
 * when the cookie is not that account, so a log never lands in somebody else's cloud copy.
 */
export type BackupApi = {
  put(request: {
    accountId: string;
    baseVersion: number;
    hash: string;
    body: string;
  }): Promise<PutResult>;
  get(accountId: string): Promise<GetResult>;
};

export type UploadDeps = {
  api: BackupApi;
  /** The log as saved on the phone, not the copy in memory. */
  loadState(): LogState;
  loadRecord(): BackupRecord | null;
  saveRecord(record: BackupRecord): void;
  now(): Date;
  /** The cloud copy now holds this log: an upload was answered 200, or nothing was waiting. */
  synced?(copied: LogState): void;
};

export type UploadOutcome =
  | { kind: "not-linked" }
  | { kind: "nothing-waiting" }
  | { kind: "uploaded"; version: number }
  // The backup moved for a reason other than this phone: the parent chooses.
  | { kind: "choice"; server: SnapshotSummary | null; version: number }
  | { kind: "signed-out" }
  // The record changed while the request was out (another tab restored, kept or unlinked): the
  // answer is dropped and the next trigger starts from what is stored now.
  | { kind: "superseded" }
  | { kind: "failed" };

export function loadSavedState(): LogState {
  return loadLog().state;
}

/**
 * One upload attempt. Uploads nothing unless the phone is linked to `accountId`,
 * settles an unanswered earlier upload first, and never throws: a failure leaves the
 * log waiting for the next trigger.
 */
export async function runUpload(rawDeps: UploadDeps, accountId: string): Promise<UploadOutcome> {
  const start = rawDeps.loadRecord();
  if (!start || start.accountId !== accountId) return { kind: "not-linked" };
  const deps = writeOnlyIfUnchanged(rawDeps, accountId, start);
  let record = start;

  if (record.pending) {
    const settled = await settlePending(deps, accountId, record, record.pending);
    if (settled.kind !== "settled") return settled;
    record = settled.record;
  }

  const state = deps.loadState();
  const hash = hashState(state);
  if (hash === record.uploadedHash) {
    deps.synced?.(state);
    return { kind: "nothing-waiting" };
  }

  if (!deps.saveRecord({ ...record, pending: { hash, baseVersion: record.version } })) {
    return { kind: "superseded" };
  }
  const result = await deps.api.put({
    accountId,
    baseVersion: record.version,
    hash,
    body: snapshotJson(snapshotOf(state)),
  });
  switch (result.kind) {
    case "ok":
      if (
        !deps.saveRecord({
          ...record,
          version: result.version,
          uploadedHash: hash,
          pending: null,
          uploadedAt: deps.now().toISOString(),
        })
      ) {
        return { kind: "superseded" };
      }
      deps.synced?.(state);
      return { kind: "uploaded", version: result.version };
    case "conflict":
      if (!deps.saveRecord({ ...record, pending: null })) return { kind: "superseded" };
      return { kind: "choice", server: result.summary, version: result.version };
    case "unauthorized":
      deps.saveRecord({ ...record, pending: null });
      return { kind: "signed-out" };
    case "failed":
      // The request may have landed: `pending` stays set and is settled next time.
      return { kind: "failed" };
  }
}

// The record is written from a copy read before an await, so the write re-reads what is stored
// and goes through only if it is still what this attempt last read or wrote. An answer can
// arrive after the parent signed out of this account, deleted it, or restored or kept in
// another tab: the record is then gone or newer, and a late answer must not bring it back or
// overwrite it. `saveRecord` says whether it wrote.
type GuardedDeps = Omit<UploadDeps, "saveRecord"> & { saveRecord(record: BackupRecord): boolean };

function writeOnlyIfUnchanged(deps: UploadDeps, accountId: string, start: BackupRecord): GuardedDeps {
  let expected = storedRecordForm(start);
  return {
    ...deps,
    saveRecord(record) {
      const stored = deps.loadRecord();
      if (stored?.accountId !== accountId || storedRecordForm(stored) !== expected) return false;
      deps.saveRecord(record);
      expected = storedRecordForm(record);
      return true;
    },
  };
}

type Settled = { kind: "settled"; record: BackupRecord };
type Stopped = Extract<UploadOutcome, { kind: "choice" | "signed-out" | "superseded" | "failed" }>;

async function settlePending(
  deps: GuardedDeps,
  accountId: string,
  record: BackupRecord,
  pending: NonNullable<BackupRecord["pending"]>,
): Promise<Settled | Stopped> {
  const server = await deps.api.get(accountId);
  if (server.kind === "unauthorized") return { kind: "signed-out" };
  if (server.kind === "failed") return { kind: "failed" };
  if (server.kind === "none") {
    if (pending.baseVersion !== 0) return { kind: "choice", server: null, version: 0 };
    return clear(deps, record);
  }
  if (server.hash === pending.hash) {
    // The earlier upload landed and only its answer was lost.
    const adopted = {
      ...record,
      version: server.version,
      uploadedHash: pending.hash,
      pending: null,
      uploadedAt: deps.now().toISOString(),
    };
    if (!deps.saveRecord(adopted)) return { kind: "superseded" };
    return { kind: "settled", record: adopted };
  }
  if (server.version === pending.baseVersion) return clear(deps, record);
  return { kind: "choice", server: server.summary, version: server.version };
}

function clear(deps: GuardedDeps, record: BackupRecord): Settled | Stopped {
  const cleared = { ...record, pending: null };
  if (!deps.saveRecord(cleared)) return { kind: "superseded" };
  return { kind: "settled", record: cleared };
}
