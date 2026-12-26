import { entryStartMs } from "@/naptap/domain/entry-span.ts";
import { deleteEntry } from "@/naptap/domain/log/entries.ts";
import type { LogEntry, LogState } from "@/naptap/domain/types.ts";
import { applyProposedEntry, type SkipReason } from "./apply.ts";
import { chain, type Change } from "@/naptap/domain/change.ts";
import type { CommitOutcome } from "@/naptap/storage/commit.ts";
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
import type { Ack, ExpiredItem, PendingItem } from "./types.ts";

export type PullDeps = {
  api: InboxApi;
  /** The log as saved on the phone, or null when it cannot be read (nothing is judged then). */
  loadState(): LogState | null;
  /**
   * The ordinary Save path: runs the recipe on the log and saves it. True only if it saved.
   * `quiet` keeps a failed Save from raising the save-failed notice.
   */
  commit<P extends string>(recipe: (state: LogState) => Change<P>, options?: { quiet?: boolean }): CommitOutcome<P>;
  loadRecord(): InboxRecord | null;
  saveRecord(record: InboxRecord): void;
  /** False once this phone is no longer linked to the account: a late answer then writes nothing. */
  active(): boolean;
  now(): Date;
};

export type Landed = { id: string; batchId: string; entry: LogEntry; heard?: string };
export type Passed = { id: string; reason: SkipReason; entry: LogEntry; heard?: string };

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

/**
 * The record, read and written one synchronous step at a time. Every change reads what is
 * saved now and writes the result back before anything else can run, so a pull, an ack after
 * an upload, a Desfazer and another tab never overwrite one another with a stale copy. A late
 * write after the phone was unlinked is dropped.
 */
function recordOf(deps: PullDeps, accountId: string) {
  const current = (): InboxRecord => {
    const saved = deps.loadRecord();
    return saved && saved.accountId === accountId ? saved : emptyInboxRecord(accountId);
  };
  const update = (change: (record: InboxRecord) => InboxRecord): InboxRecord => {
    const next = change(current());
    if (deps.active()) deps.saveRecord(next);
    return next;
  };
  return { current, update };
}

/** The acks that may go now: skipped and discarded at once, applied only once the copy holds them. */
function readyAcks(record: InboxRecord): Ack[] {
  return record.unacked
    .filter((item) => item.status !== "applied" || item.synced === true)
    .map((item) => ({ id: item.id, status: item.status }));
}

async function flushAcks(deps: PullDeps, accountId: string): Promise<Flush> {
  const store = recordOf(deps, accountId);
  const acks = readyAcks(store.current());
  if (acks.length === 0) return "ok";
  const answer = await deps.api.ack(acks);
  if (answer.kind === "unauthorized") return "signed-out";
  if (answer.kind === "failed") return "failed";
  // Only what was sent, with the status it was sent with: an id that changed meanwhile goes again.
  const sent = new Map(acks.map((ack) => [ack.id, ack.status]));
  store.update((record) => ({
    ...record,
    unacked: record.unacked.filter((item) => sent.get(item.id) !== item.status),
  }));
  return "ok";
}

/** Writes down the expiries a GET handed over: the server forgets them as it reports them. */
function recordExpired(
  store: ReturnType<typeof recordOf>,
  expired: ExpiredItem[],
  nowDate: Date,
): void {
  if (expired.length === 0) return;
  store.update((record) => {
    let next = record;
    for (const item of expired) {
      // An id the phone already has an outcome for keeps it: a row that was added and then expired
      // unacked on the server (a week offline) is still in the log, and Conta must not say it
      // was not added.
      if (next.outcomes.some((outcome) => outcome.id === item.id)) continue;
      next = withOutcome(
        next,
        { id: item.id, status: "expired", at: nowDate.toISOString(), ...(item.heard ? { heard: item.heard } : {}) },
        nowDate.getTime(),
      );
    }
    return next;
  });
}

/**
 * Tells the server which expiry notices this phone now has, so it stops sending them. Best
 * effort: a notice not acknowledged comes again, and an id already recorded is not recorded twice.
 */
async function ackExpired(deps: PullDeps, expired: ExpiredItem[]): Promise<void> {
  if (expired.length > 0) await deps.api.ack([], expired.map((item) => item.id));
}

/**
 * One pull of the assistant inbox (ADR 0002, section 4). `apply` is a linked phone: it adds
 * the pending items to the log through `deps.commit`, one at a time. Without `apply` (signed
 * in, not linked) it only looks, so Conta can say that items are waiting. Never throws: a
 * failure leaves everything pending for the next trigger.
 */
export async function runPull(
  deps: PullDeps,
  accountId: string,
  mode: "apply" | "peek",
): Promise<PullOutcome> {
  if (!deps.active()) return { kind: "failed" };
  const store = recordOf(deps, accountId);

  if (mode === "apply") {
    const startedAt = deps.now();
    const state = deps.loadState();
    if (!state) return { kind: "failed" };
    // An applied row that is no longer in the log was removed by the parent: it must not come back.
    const present = new Set(state.entries.map((entry) => entry.id));
    store.update((record) => {
      let next = record;
      for (const item of record.unacked) {
        if (item.status === "applied" && !present.has(item.id)) {
          next = reviseOutcome(withUnacked(next, { id: item.id, status: "discarded" }), item.id, "discarded", startedAt.toISOString(), startedAt.getTime());
        }
      }
      return next;
    });
    if ((await flushAcks(deps, accountId)) === "signed-out") return { kind: "signed-out" };
  }

  const answer = await deps.api.get();
  if (answer.kind === "unauthorized") return { kind: "signed-out" };
  if (answer.kind === "failed") return { kind: "failed" };
  // The answer may have taken a while. If the phone was unlinked meanwhile (the account was
  // deleted, or signed out and in as another), nothing it holds may be written: not the log
  // and not the record.
  if (!deps.active()) return { kind: "failed" };

  // The clock for everything from here on is read after the answer, not before the request:
  // an end that was too far ahead when it was sent may be inside the skew budget now.
  const nowDate = deps.now();
  const nowMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();

  // The server tells each expiry once: write it down before anything else can fail.
  recordExpired(store, answer.expired, nowDate);

  const before = store.current();
  const known = new Set(before.unacked.map((item) => item.id));
  // The rows of one POST share a `createdAt` and may come in any order. They land by when they
  // happened: whether a sleep is a nap or the night is read from the sleeps already in the log. A
  // row with no time to read goes last, to be skipped as invalid.
  const startOf = (item: PendingItem) => {
    const ms = entryStartMs(item.entry);
    return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
  };
  const items: PendingItem[] = answer.items
    .filter((item) => !known.has(item.id))
    .sort(
      (left, right) =>
        Date.parse(left.createdAt) - Date.parse(right.createdAt) ||
        startOf(left) - startOf(right),
    );

  // A POST of more than ten entries waits for the parent. The batch stays held while any of
  // its items are on the server, so an item left over from it is not auto-applied later.
  // `sizes` counts every item of a batch the server still holds, the ones this phone has
  // already added (waiting for their ack) included: a yes stays kept until the batch is gone
  // from the server, and a Restore that makes the phone add the rows again does not hold them
  // again. `counts` is only what is left to deal with now.
  const sizes = new Map<string, number>();
  for (const item of answer.items) sizes.set(item.batchId, (sizes.get(item.batchId) ?? 0) + 1);
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.batchId, (counts.get(item.batchId) ?? 0) + 1);
  const confirmed = before.confirmed.filter((batchId) => sizes.has(batchId));
  const heldIds = new Set<string>();
  for (const [batchId, size] of sizes) {
    const wasHeld = before.held.some((batch) => batch.batchId === batchId);
    if ((size > AUTO_APPLY_BATCH_MAX || wasHeld) && !confirmed.includes(batchId) && counts.has(batchId)) {
      heldIds.add(batchId);
    }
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
      // Unlinked while this pull was applying (a Save is not interrupted, but the next one is).
      if (!deps.active()) {
        waiting += items.length - index;
        break;
      }
      // What the recipe saw, read back after `commit` (the recipe runs inside it).
      const trace: {
        landed: LogEntry | null;
        reason: SkipReason | null;
        typeName: (typeId: string) => string | undefined;
      } = { landed: null, reason: null, typeName: () => undefined };
      const outcome = deps.commit(
        (state) => {
          trace.typeName = (typeId) => state.eventTypes.find((type) => type.id === typeId)?.name;
          const change = applyProposedEntry(state, item.entry, nowDate);
          if (change.kind === "changed") trace.landed = change.state.entries[change.state.entries.length - 1];
          if (change.kind === "refused") trace.reason = change.problem;
          return change;
        },
        // The parent did not just ask for this write: a failed Save is retried at the next
        // pull, and does not use the save-failed notice (ADR 0002, section 4).
        { quiet: true },
      );
      const heard = item.heard ? { heard: item.heard } : {};
      if (trace.landed && outcome.how !== "saved") {
        // A failed Save changes nothing and acks nothing; the next pull tries again.
        saveFailed = true;
        waiting += items.length - index;
        break;
      }
      const landed = trace.landed;
      if (landed) {
        store.update((record) =>
          withOutcome(
            withUnacked(record, { id: item.id, status: "applied" }),
            { id: item.id, status: "applied", at: nowIso, ...heard, label: labelOf(landed, trace.typeName) },
            nowMs,
          ),
        );
        applied.push({ id: item.id, batchId: item.batchId, entry: landed, ...heard });
      } else if (trace.reason) {
        const reason = trace.reason;
        store.update((record) =>
          withOutcome(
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
          ),
        );
        skipped.push({ id: item.id, reason, entry: item.entry, ...heard });
      } else {
        // Ahead of the clock: stays pending.
        waiting += 1;
      }
    }
  }

  // A yes the parent gave while the GET was out (Adicionar saves it on its own) is in the record
  // now, not in `before`: keep it, and do not hold that batch again.
  store.update((record) => {
    const confirmedNow = record.confirmed.filter((batchId) => sizes.has(batchId));
    return {
      ...record,
      held: held.filter((batch) => !confirmedNow.includes(batch.batchId)),
      confirmed: confirmedNow,
      waiting,
      lastPullAt: nowIso,
    };
  });
  await ackExpired(deps, answer.expired);
  if (mode === "apply" && (await flushAcks(deps, accountId)) === "signed-out") {
    return { kind: "signed-out" };
  }
  return { kind: "pulled", applied, skipped, waiting, held, saveFailed };
}

/**
 * The cloud copy now holds `synced` (an upload answered 200, or nothing was waiting): the
 * applied ids it contains may be acked. Others stay unacked until a copy holds them.
 */
export async function ackSynced(deps: PullDeps, accountId: string, synced: LogState): Promise<Flush> {
  const store = recordOf(deps, accountId);
  const loaded = deps.loadRecord();
  if (!loaded || loaded.accountId !== accountId) return "ok";
  const present = new Set(synced.entries.map((entry) => entry.id));
  store.update((record) => ({
    ...record,
    unacked: record.unacked.map((item) =>
      item.status === "applied" && present.has(item.id) ? { ...item, synced: true } : item,
    ),
  }));
  return flushAcks(deps, accountId);
}

/** The parent said yes to a held batch on Conta: the next pull applies its items. */
export function confirmBatch(record: InboxRecord, batchId: string): InboxRecord {
  return {
    ...record,
    held: record.held.filter((batch) => batch.batchId !== batchId),
    confirmed: [...record.confirmed.filter((id) => id !== batchId), batchId],
  };
}

/**
 * Desfazer on the toast: deletes the entries the pull just added through `commit(deleteEntry)`
 * and acks them as discarded, so they do not come back. False, with nothing changed, when the
 * Save fails. An id that is already gone from the log is still acked as discarded.
 */
export async function undoApplied(deps: PullDeps, accountId: string, ids: string[]): Promise<boolean> {
  const drop = new Set(ids);
  const outcome = deps.commit((state) => chain(state, ids.map((id) => (current: LogState) => deleteEntry(current, id))));
  const saved = outcome.how === "saved";
  const present = deps.loadState()?.entries.some((entry) => drop.has(entry.id)) ?? false;
  if (!saved && present) return false;
  const nowDate = deps.now();
  recordOf(deps, accountId).update((record) => {
    let next = record;
    for (const id of ids) {
      next = reviseOutcome(withUnacked(next, { id, status: "discarded" }), id, "discarded", nowDate.toISOString(), nowDate.getTime());
    }
    return next;
  });
  await flushAcks(deps, accountId);
  return true;
}

/**
 * "Descartar" on a held batch: the items of that batch still on the server are acked as
 * discarded without ever touching the log. False when the server could not be read.
 */
export async function discardBatch(deps: PullDeps, accountId: string, batchId: string): Promise<boolean> {
  const store = recordOf(deps, accountId);
  // A yes already given (Adicionar) wins: that batch is the parent's to add, not to discard.
  if (store.current().confirmed.includes(batchId)) return false;
  const answer = await deps.api.get();
  if (answer.kind !== "ok") return false;
  const nowDate = deps.now();
  // This GET hands the expiries over too, once: they are written down like a pull's.
  recordExpired(recordOf(deps, accountId), answer.expired, nowDate);
  await ackExpired(deps, answer.expired);
  let discarded = true;
  store.update((record) => {
    // Read again at write time: Adicionar may have been tapped while the GET was out.
    if (record.confirmed.includes(batchId)) {
      discarded = false;
      return record;
    }
    const known = new Set(record.unacked.map((item) => item.id));
    let next = record;
    for (const item of answer.items) {
      if (item.batchId !== batchId || known.has(item.id)) continue;
      next = withOutcome(
        withUnacked(next, { id: item.id, status: "discarded" }),
        { id: item.id, status: "discarded", at: nowDate.toISOString(), ...(item.heard ? { heard: item.heard } : {}) },
        nowDate.getTime(),
      );
    }
    return { ...next, held: next.held.filter((batch) => batch.batchId !== batchId) };
  });
  if (discarded) await flushAcks(deps, accountId);
  return discarded;
}
