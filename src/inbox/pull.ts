import type { DaybookEntry, DaybookState } from "../daybook/types.ts";
import { applyProposedEntry, decideProposed, type SkipReason } from "./apply.ts";
import type { InboxApi } from "./client.ts";
import { AUTO_APPLY_BATCH_MAX } from "./limits.ts";
import {
  emptyInboxRecord,
  labelOf,
  reviseOutcome,
  withOutcome,
  withUnacked,
  type HeldBatch,
  type InboxRecord,
} from "./record.ts";
import type { Ack, PendingItem } from "./types.ts";

export type PullDeps = {
  api: InboxApi;
  /** The log as saved on the phone, or null when it cannot be read (nothing is judged then). */
  loadState(): DaybookState | null;
  /**
   * The ordinary Save path: runs the recipe on the log and saves it. True only if it saved.
   * `quiet` keeps a failed Save from raising the save-failed notice.
   */
  commit(recipe: (state: DaybookState) => DaybookState, options?: { quiet?: boolean }): boolean;
  loadRecord(): InboxRecord | null;
  saveRecord(record: InboxRecord): void;
  /** False once this phone is no longer linked to the account: a late answer then writes nothing. */
  active(): boolean;
  now(): Date;
};

export type Landed = { id: string; batchId: string; entry: DaybookEntry; heard?: string };
export type Passed = { id: string; reason: SkipReason; entry: DaybookEntry; heard?: string };

export type PullOutcome =
  | {
      kind: "pulled";
      /** Entries this pull added to the log. */
      applied: Landed[];
      /** Entries it left out, with why. */
      skipped: Passed[];
      /** Items still on the server that this phone has not dealt with. */
      waiting: number;
      held: HeldBatch[];
      /** A Save failed: the rest of the batch is left for the next pull. */
      saveFailed: boolean;
    }
  | { kind: "signed-out" }
  | { kind: "failed" };

type Flush = "ok" | "signed-out" | "failed";

/** The acks that may go now: skipped and discarded at once, applied only once the copy holds them. */
function readyAcks(record: InboxRecord): Ack[] {
  return record.unacked
    .filter((item) => item.status !== "applied" || item.synced === true)
    .map((item) => ({ id: item.id, status: item.status }));
}

async function flushAcks(deps: PullDeps, record: InboxRecord): Promise<{ record: InboxRecord; result: Flush }> {
  const acks = readyAcks(record);
  if (acks.length === 0) return { record, result: "ok" };
  const answer = await deps.api.ack(acks);
  if (answer.kind === "unauthorized") return { record, result: "signed-out" };
  if (answer.kind === "failed") return { record, result: "failed" };
  // Re-read: the record may have moved while the request was out (a Desfazer, a pull in another tab).
  const latest = deps.loadRecord();
  const base = latest?.accountId === record.accountId ? latest : record;
  const sent = new Set(acks.map((ack) => ack.id));
  const sentStatus = new Map(acks.map((ack) => [ack.id, ack.status]));
  const next: InboxRecord = {
    ...base,
    // Only what was sent: an id whose status changed meanwhile is sent again next time.
    unacked: base.unacked.filter((item) => !(sent.has(item.id) && sentStatus.get(item.id) === item.status)),
  };
  return { record: next, result: "ok" };
}

/**
 * One pull of the assistant inbox (ADR 0002, section 4). `apply` is a linked phone: it adds
 * the pending items to the log through `deps.commit`, one at a time. Without `apply` (signed
 * in, not linked) it only looks, so Conta can say that items are waiting. Never throws: a
 * failure leaves everything pending for the next trigger.
 */
export async function runPull(
  rawDeps: PullDeps,
  accountId: string,
  mode: "apply" | "peek",
): Promise<PullOutcome> {
  const deps: PullDeps = {
    ...rawDeps,
    saveRecord(next) {
      if (rawDeps.active()) rawDeps.saveRecord(next);
    },
  };
  const nowDate = deps.now();
  const nowMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();
  const loaded = deps.loadRecord();
  let record = loaded && loaded.accountId === accountId ? loaded : emptyInboxRecord(accountId);
  const save = (next: InboxRecord) => {
    record = next;
    deps.saveRecord(next);
  };

  if (mode === "apply") {
    const state = deps.loadState();
    if (!state) return { kind: "failed" };
    // An applied row that is no longer in the log was removed by the parent: it must not come back.
    const present = new Set(state.entries.map((entry) => entry.id));
    for (const item of record.unacked) {
      if (item.status === "applied" && !present.has(item.id)) {
        record = reviseOutcome(withUnacked(record, { id: item.id, status: "discarded" }), item.id, "discarded", nowIso, nowMs);
      }
    }
    save(record);
    const flushed = await flushAcks(deps, record);
    if (flushed.result === "signed-out") return { kind: "signed-out" };
    save(flushed.record);
  }

  const answer = await deps.api.get();
  if (answer.kind === "unauthorized") return { kind: "signed-out" };
  if (answer.kind === "failed") return { kind: "failed" };

  // The server tells each expiry once: write it down before anything else can fail.
  for (const expired of answer.expired) {
    if (record.outcomes.some((outcome) => outcome.id === expired.id && outcome.status === "expired")) continue;
    record = withOutcome(
      record,
      { id: expired.id, status: "expired", at: nowIso, ...(expired.heard ? { heard: expired.heard } : {}) },
      nowMs,
    );
  }

  const known = new Set(record.unacked.map((item) => item.id));
  const items: PendingItem[] = answer.items
    .filter((item) => !known.has(item.id))
    .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));

  // A POST of more than ten entries waits for the parent. The batch stays held while any of
  // its items are on the server, so an item left over from it is not auto-applied later.
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.batchId, (counts.get(item.batchId) ?? 0) + 1);
  const confirmed = record.confirmed.filter((batchId) => counts.has(batchId));
  const heldIds = new Set<string>();
  for (const [batchId, count] of counts) {
    const wasHeld = record.held.some((batch) => batch.batchId === batchId);
    if ((count > AUTO_APPLY_BATCH_MAX || wasHeld) && !confirmed.includes(batchId)) heldIds.add(batchId);
  }
  const held: HeldBatch[] = [...heldIds].map((batchId) => ({ batchId, count: counts.get(batchId) ?? 0 }));

  const applied: Landed[] = [];
  const skipped: Passed[] = [];
  let waiting = 0;
  let saveFailed = false;

  if (mode === "peek") {
    waiting = items.length;
  } else {
    for (const [index, item] of items.entries()) {
      if (heldIds.has(item.batchId)) {
        waiting += 1;
        continue;
      }
      // What the recipe saw, read back after `commit` (the recipe runs inside it).
      const trace: {
        landed: DaybookEntry | null;
        reason: SkipReason | null;
        typeName: (typeId: string) => string | undefined;
      } = { landed: null, reason: null, typeName: () => undefined };
      const saved = deps.commit(
        (state) => {
          trace.typeName = (typeId) => state.eventTypes.find((type) => type.id === typeId)?.name;
          const next = applyProposedEntry(state, item.entry, nowDate);
          if (next !== state) {
            trace.landed = next.entries[next.entries.length - 1];
            return next;
          }
          const decision = decideProposed(state, item.entry, nowMs);
          if (decision.kind === "skip") trace.reason = decision.reason;
          return state;
        },
        // The parent did not just ask for this write: a failed Save is retried at the next
        // pull, and does not use the save-failed notice (ADR 0002, section 4).
        { quiet: true },
      );
      const heard = item.heard ? { heard: item.heard } : {};
      if (trace.landed && !saved) {
        // A failed Save changes nothing and acks nothing; the next pull tries again.
        saveFailed = true;
        waiting += items.length - index;
        break;
      }
      if (trace.landed) {
        record = withOutcome(
          withUnacked(record, { id: item.id, status: "applied" }),
          { id: item.id, status: "applied", at: nowIso, ...heard, label: labelOf(trace.landed, trace.typeName) },
          nowMs,
        );
        applied.push({ id: item.id, batchId: item.batchId, entry: trace.landed, ...heard });
      } else if (trace.reason) {
        const reason = trace.reason;
        record = withOutcome(
          withUnacked(record, { id: item.id, status: "skipped" }),
          {
            id: item.id,
            status: "skipped",
            reason,
            at: nowIso,
            ...heard,
            // An entry the parser refuses has nothing worth naming.
            ...(reason === "invalid" ? {} : { label: labelOf(item.entry, trace.typeName) }),
          },
          nowMs,
        );
        skipped.push({ id: item.id, reason, entry: item.entry, ...heard });
      } else {
        // Ahead of the clock: stays pending.
        waiting += 1;
      }
      save(record);
    }
  }

  save({ ...record, held, confirmed, waiting, lastPullAt: nowIso });
  if (mode === "apply") {
    const flushed = await flushAcks(deps, record);
    if (flushed.result === "signed-out") return { kind: "signed-out" };
    save(flushed.record);
  }
  return { kind: "pulled", applied, skipped, waiting, held, saveFailed };
}

/**
 * The cloud copy now holds `synced` (an upload answered 200, or nothing was waiting): the
 * applied ids it contains may be acked. Others stay unacked until a copy holds them.
 */
export async function ackSynced(deps: PullDeps, accountId: string, synced: DaybookState): Promise<Flush> {
  const loaded = deps.loadRecord();
  if (!loaded || loaded.accountId !== accountId || !deps.active()) return "ok";
  const present = new Set(synced.entries.map((entry) => entry.id));
  const marked: InboxRecord = {
    ...loaded,
    unacked: loaded.unacked.map((item) =>
      item.status === "applied" && present.has(item.id) ? { ...item, synced: true } : item,
    ),
  };
  deps.saveRecord(marked);
  const flushed = await flushAcks(deps, marked);
  if (flushed.result === "ok" && deps.active()) deps.saveRecord(flushed.record);
  return flushed.result;
}

/** The parent said yes to a held batch on Conta: the next pull applies its items. */
export function confirmBatch(record: InboxRecord, batchId: string): InboxRecord {
  return {
    ...record,
    held: record.held.filter((batch) => batch.batchId !== batchId),
    confirmed: [...record.confirmed.filter((id) => id !== batchId), batchId],
  };
}
