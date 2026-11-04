import { sha256Hex } from "../../backup/snapshot.ts";
import type { StoreData } from "../../backup/server/store.ts";
import type { DaybookEntry } from "@/daybook/domain/types.ts";
import {
  HOUR_MS,
  ITEM_TTL_MS,
  MAX_NEW_ITEMS_PER_HOUR,
  MAX_PENDING_ITEMS,
  MAX_POSTS_PER_HOUR,
  TOMBSTONE_TTL_MS,
} from "../limits.ts";
import { canonicalEntry } from "../parse.ts";
import type {
  Ack,
  ExpiredItem,
  PendingItem,
  PostStatus,
  ProposedItem,
  TombstoneStatus,
} from "../types.ts";

// The inbox tables of ADR 0002, section 1, kept inside the store's data so they share its
// persistence (and its deletion): the assistant key, the pending items, the tombstones and
// the rate window. Nothing here touches `backups`: the server still never merges.

export type InboxKeyRow = { tokenHash: string; createdAt: number };
export type InboxItemRow = {
  id: string;
  batchId: string;
  entry: DaybookEntry;
  entryHash: string;
  heard?: string;
  createdAt: number;
  expiresAt: number;
};
export type TombstoneRow = { entryHash: string; status: TombstoneStatus; createdAt: number };
export type RateRow = { posts: number[]; items: number[] };

/** The inbox part of the store's data, one entry per account. */
export type InboxData = {
  inboxKeys: Record<string, InboxKeyRow>;
  inboxItems: Record<string, InboxItemRow[]>;
  inboxTombstones: Record<string, Record<string, TombstoneRow>>;
  inboxRate: Record<string, RateRow>;
  /** Items that expired, handed over on every read until the phone acks the ones it recorded. */
  inboxExpired: Record<string, ExpiredItem[]>;
};

export function emptyInboxData(): InboxData {
  return { inboxKeys: {}, inboxItems: {}, inboxTombstones: {}, inboxRate: {}, inboxExpired: {} };
}

export type PostInboxResult =
  | { ok: true; results: { id: string; status: PostStatus }[] }
  // The same id with a different entry: nothing was stored.
  | { ok: false; reason: "conflict"; id: string }
  | { ok: false; reason: "rate"; retryAfterMs: number }
  | { ok: false; reason: "full" }
  | { ok: false; reason: "no-account" };

export type ListInboxResult = { items: PendingItem[]; expired: ExpiredItem[] };

// The phone keeps only its newest 20 outcomes (OUTCOMES_KEPT in the phone's record), so a longer
// list here would be trimmed the moment it arrived: the oldest expiries are tombstoned either way.
const EXPIRED_KEPT = 20;

// Tombstones sit on a plain object, and the id is the assistant's to choose: an id of `__proto__`
// would set the prototype, vanish from the saved JSON, and let the same id in again. A prefix
// makes every id an ordinary key. Postgres stores the raw id; load/save uses this same prefix.
export const tombstoneKey = (id: string) => `id:${id}`;
export const tombstoneId = (key: string) => key.slice(3);

export type AccountData = Pick<StoreData, "accounts"> & InboxData;

/** Drops what has run out for one account: late items, old tombstones, old rate stamps. */
export function sweep(data: InboxData, accountId: string, now: number): void {
  const rows = data.inboxItems[accountId] ?? [];
  const tombstones = (data.inboxTombstones[accountId] ??= {});
  const kept: InboxItemRow[] = [];
  for (const row of rows) {
    if (row.expiresAt > now) {
      kept.push(row);
      continue;
    }
    tombstones[tombstoneKey(row.id)] = { entryHash: row.entryHash, status: "expired", createdAt: now };
    const expired = (data.inboxExpired[accountId] ??= []);
    expired.push({ id: row.id, ...(row.heard === undefined ? {} : { heard: row.heard }) });
    if (expired.length > EXPIRED_KEPT) expired.splice(0, expired.length - EXPIRED_KEPT);
  }
  if (kept.length > 0 || rows.length > 0) data.inboxItems[accountId] = kept;
  for (const [id, tombstone] of Object.entries(tombstones)) {
    if (now - tombstone.createdAt >= TOMBSTONE_TTL_MS) delete tombstones[id];
  }
  const rate = data.inboxRate[accountId];
  if (rate) {
    rate.posts = rate.posts.filter((at) => now - at < HOUR_MS);
    rate.items = rate.items.filter((at) => now - at < HOUR_MS);
  }
}

/** Milliseconds until the `count` oldest of the stamps `at` are an hour old. */
function waitFor(at: number[], count: number, now: number): number {
  if (count <= 0) return 0;
  const oldestFirst = [...at].sort((a, b) => a - b);
  return Math.max(1, oldestFirst[count - 1] + HOUR_MS - now);
}

export function removeInboxData(data: InboxData, accountId: string): void {
  delete data.inboxKeys[accountId];
  delete data.inboxItems[accountId];
  delete data.inboxTombstones[accountId];
  delete data.inboxRate[accountId];
  delete data.inboxExpired[accountId];
}

/**
 * Sweep every account that still has inbox rows. `inboxItems` is how many pending rows
 * expired; `tombstones` is how many aged-out tombstones were dropped (new expiry
 * tombstones are not counted).
 */
export function cleanupInboxData(data: InboxData, now: number): { inboxItems: number; tombstones: number } {
  let inboxItems = 0;
  let tombstones = 0;
  const ids = new Set([
    ...Object.keys(data.inboxItems),
    ...Object.keys(data.inboxTombstones),
    ...Object.keys(data.inboxRate),
    ...Object.keys(data.inboxExpired),
  ]);
  for (const id of ids) {
    const itemCount = data.inboxItems[id]?.length ?? 0;
    const tombCount = Object.keys(data.inboxTombstones[id] ?? {}).length;
    sweep(data, id, now);
    const expiredNow = itemCount - (data.inboxItems[id]?.length ?? 0);
    inboxItems += expiredNow;
    tombstones += tombCount + expiredNow - Object.keys(data.inboxTombstones[id] ?? {}).length;
  }
  return { inboxItems, tombstones };
}

export function postInboxOn(
  data: AccountData,
  accountId: string,
  items: ProposedItem[],
  now: number,
  newBatchId: () => string,
): PostInboxResult {
  if (!data.accounts[accountId]) return { ok: false, reason: "no-account" };
  sweep(data, accountId, now);
  const rows = (data.inboxItems[accountId] ??= []);
  const tombstones = (data.inboxTombstones[accountId] ??= {});

  // Settle every item against what is known before storing any, so a conflict
  // anywhere stores nothing.
  const results: { id: string; status: PostStatus }[] = [];
  const fresh: { item: ProposedItem; entryHash: string }[] = [];
  const seen = new Map<string, string>();
  for (const item of items) {
    const entryHash = sha256Hex(canonicalEntry(item.entry));
    const earlier = seen.get(item.id);
    const known =
      earlier ?? rows.find((row) => row.id === item.id)?.entryHash ?? tombstones[tombstoneKey(item.id)]?.entryHash;
    if (known !== undefined) {
      if (known !== entryHash) return { ok: false, reason: "conflict", id: item.id };
      results.push({ id: item.id, status: "duplicate" });
      continue;
    }
    seen.set(item.id, entryHash);
    fresh.push({ item, entryHash });
    results.push({ id: item.id, status: "stored" });
  }
  // A retry of ids the inbox already knows costs nothing.
  if (fresh.length === 0) return { ok: true, results };

  const rate = (data.inboxRate[accountId] ??= { posts: [], items: [] });
  // How many stamps must age out before this POST fits, and for how long.
  const postWait = waitFor(rate.posts, rate.posts.length - (MAX_POSTS_PER_HOUR - 1), now);
  const itemWait = waitFor(rate.items, rate.items.length + fresh.length - MAX_NEW_ITEMS_PER_HOUR, now);
  if (postWait > 0 || itemWait > 0) {
    return { ok: false, reason: "rate", retryAfterMs: Math.max(postWait, itemWait) };
  }
  if (rows.length + fresh.length > MAX_PENDING_ITEMS) return { ok: false, reason: "full" };

  rate.posts.push(now);
  for (let i = 0; i < fresh.length; i += 1) rate.items.push(now);
  const batchId = newBatchId();
  for (const { item, entryHash } of fresh) {
    rows.push({
      id: item.id,
      batchId,
      entry: item.entry,
      entryHash,
      ...(item.heard === undefined ? {} : { heard: item.heard }),
      createdAt: now,
      expiresAt: now + ITEM_TTL_MS,
    });
  }
  return { ok: true, results };
}

export function listInboxOn(data: AccountData, accountId: string, now: number): ListInboxResult {
  if (!data.accounts[accountId]) return { items: [], expired: [] };
  sweep(data, accountId, now);
  // Kept until the phone acks the ids it recorded: a response that never arrived is not a
  // lost notice, it is sent again.
  const expired = [...(data.inboxExpired[accountId] ?? [])];
  const items = (data.inboxItems[accountId] ?? []).map((row) => ({
    id: row.id,
    batchId: row.batchId,
    entry: row.entry,
    ...(row.heard === undefined ? {} : { heard: row.heard }),
    createdAt: new Date(row.createdAt).toISOString(),
  }));
  return { items, expired };
}

export function ackInboxOn(
  data: AccountData,
  accountId: string,
  acks: Ack[],
  now: number,
  recorded: string[] = [],
): number {
  if (!data.accounts[accountId]) return 0;
  sweep(data, accountId, now);
  const rows = (data.inboxItems[accountId] ??= []);
  const tombstones = (data.inboxTombstones[accountId] ??= {});
  let removed = 0;
  if (recorded.length > 0 && data.inboxExpired[accountId]) {
    const done = new Set(recorded);
    data.inboxExpired[accountId] = data.inboxExpired[accountId].filter((item) => !done.has(item.id));
    if (data.inboxExpired[accountId].length === 0) delete data.inboxExpired[accountId];
  }
  for (const ack of acks) {
    const index = rows.findIndex((row) => row.id === ack.id);
    if (index === -1) continue;
    tombstones[tombstoneKey(ack.id)] = { entryHash: rows[index].entryHash, status: ack.status, createdAt: now };
    rows.splice(index, 1);
    removed += 1;
  }
  return removed;
}

export interface InboxStore {
  /** Replaces any earlier key: one assistant key per account. False when there is no account. */
  createInboxKey(accountId: string, tokenHash: string, now: number): Promise<boolean>;
  revokeInboxKey(accountId: string): Promise<void>;
  /** When the account's key was made, or null when it has none. */
  inboxKeyCreatedAt(accountId: string): Promise<number | null>;
  accountForInboxKey(tokenHash: string): Promise<{ id: string; email: string } | null>;
  postInbox(accountId: string, items: ProposedItem[], now: number): Promise<PostInboxResult>;
  listInbox(accountId: string, now: number): Promise<ListInboxResult>;
  /**
   * Deletes the acked pending rows and tombstones their ids, and forgets the expiry notices the
   * phone says it has recorded (`expired`). Returns how many rows went.
   */
  ackInbox(accountId: string, acks: Ack[], now: number, expired?: string[]): Promise<number>;
}

export function createInboxStore(
  exec: <T>(operation: (data: StoreData) => T) => Promise<T>,
  newBatchId: () => string,
): InboxStore {
  return {
    createInboxKey: (accountId, tokenHash, now) =>
      exec((data) => {
        if (!data.accounts[accountId]) return false;
        data.inboxKeys[accountId] = { tokenHash, createdAt: now };
        return true;
      }),
    revokeInboxKey: (accountId) =>
      exec((data) => {
        delete data.inboxKeys[accountId];
      }),
    inboxKeyCreatedAt: (accountId) =>
      exec((data) => (data.accounts[accountId] ? (data.inboxKeys[accountId]?.createdAt ?? null) : null)),
    accountForInboxKey: (tokenHash) =>
      exec((data) => {
        for (const [accountId, key] of Object.entries(data.inboxKeys)) {
          if (key.tokenHash !== tokenHash) continue;
          const account = data.accounts[accountId] as { id: string; email: string } | undefined;
          return account ? { id: account.id, email: account.email } : null;
        }
        return null;
      }),
    postInbox: (accountId, items, now) =>
      exec((data) => postInboxOn(data, accountId, items, now, newBatchId)),
    listInbox: (accountId, now) => exec((data) => listInboxOn(data, accountId, now)),
    ackInbox: (accountId, acks, now, recorded = []) =>
      exec((data) => ackInboxOn(data, accountId, acks, now, recorded)),
  };
}
