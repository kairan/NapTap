import { loadDaybook } from "../daybook/storage.ts";
import type { DaybookState } from "../daybook/types.ts";
import type { BackupRecord } from "./record.ts";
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

export type BackupApi = {
  put(request: { baseVersion: number; hash: string; body: string }): Promise<PutResult>;
  get(): Promise<GetResult>;
};

export type UploadDeps = {
  api: BackupApi;
  /** The log as saved on the phone, not the copy in memory. */
  loadState(): DaybookState;
  loadRecord(): BackupRecord | null;
  saveRecord(record: BackupRecord): void;
  now(): Date;
  /** The cloud copy now holds this log: an upload was answered 200, or nothing was waiting. */
  synced?(copied: DaybookState): void;
};

export type UploadOutcome =
  | { kind: "not-linked" }
  | { kind: "nothing-waiting" }
  | { kind: "uploaded"; version: number }
  // The backup moved for a reason other than this phone: the parent chooses.
  | { kind: "choice"; server: SnapshotSummary | null }
  | { kind: "signed-out" }
  | { kind: "failed" };

export function loadSavedState(): DaybookState {
  return loadDaybook().state;
}

/**
 * One upload attempt. Uploads nothing unless the phone is linked to `accountId`,
 * settles an unanswered earlier upload first, and never throws: a failure leaves the
 * log waiting for the next trigger.
 */
export async function runUpload(rawDeps: UploadDeps, accountId: string): Promise<UploadOutcome> {
  const deps = keepUnlinked(rawDeps, accountId);
  let record = deps.loadRecord();
  if (!record || record.accountId !== accountId) return { kind: "not-linked" };

  if (record.pending) {
    const settled = await settlePending(deps, record, record.pending);
    if (settled.kind !== "settled") return settled;
    record = settled.record;
  }

  const state = deps.loadState();
  const hash = hashState(state);
  if (hash === record.uploadedHash) {
    deps.synced?.(state);
    return { kind: "nothing-waiting" };
  }

  deps.saveRecord({ ...record, pending: { hash, baseVersion: record.version } });
  const result = await deps.api.put({
    baseVersion: record.version,
    hash,
    body: snapshotJson(snapshotOf(state)),
  });
  switch (result.kind) {
    case "ok":
      deps.saveRecord({
        ...record,
        version: result.version,
        uploadedHash: hash,
        pending: null,
        uploadedAt: deps.now().toISOString(),
      });
      deps.synced?.(state);
      return { kind: "uploaded", version: result.version };
    case "conflict":
      deps.saveRecord({ ...record, pending: null });
      return { kind: "choice", server: result.summary };
    case "unauthorized":
      deps.saveRecord({ ...record, pending: null });
      return { kind: "signed-out" };
    case "failed":
      // The request may have landed: `pending` stays set and is settled next time.
      return { kind: "failed" };
  }
}

// An answer can arrive after the parent signed out of this account or deleted it. The
// record is then gone, and a late answer must not bring it back.
function keepUnlinked(deps: UploadDeps, accountId: string): UploadDeps {
  return {
    ...deps,
    saveRecord(record) {
      if (deps.loadRecord()?.accountId === accountId) deps.saveRecord(record);
    },
  };
}

type Settled = { kind: "settled"; record: BackupRecord };
type Stopped = Extract<UploadOutcome, { kind: "choice" | "signed-out" | "failed" }>;

async function settlePending(
  deps: UploadDeps,
  record: BackupRecord,
  pending: NonNullable<BackupRecord["pending"]>,
): Promise<Settled | Stopped> {
  const server = await deps.api.get();
  if (server.kind === "unauthorized") return { kind: "signed-out" };
  if (server.kind === "failed") return { kind: "failed" };
  if (server.kind === "none") {
    if (pending.baseVersion !== 0) return { kind: "choice", server: null };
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
    deps.saveRecord(adopted);
    return { kind: "settled", record: adopted };
  }
  if (server.version === pending.baseVersion) return clear(deps, record);
  return { kind: "choice", server: server.summary };
}

function clear(deps: UploadDeps, record: BackupRecord): Settled {
  const cleared = { ...record, pending: null };
  deps.saveRecord(cleared);
  return { kind: "settled", record: cleared };
}
