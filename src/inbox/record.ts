import type { DaybookEntry } from "@/daybook/domain/types.ts";
import type { SkipReason } from "./apply.ts";
import { DAY_MS } from "./limits.ts";
import type { AckStatus } from "./types.ts";

export const INBOX_KEY = "naptap.daybook.inbox.v1";

/** The Web Lock the pull, Desfazer and Restore take, so no two of them touch the log together. */
export const INBOX_LOCK_NAME = "naptap.daybook.inbox";

export const OUTCOMES_KEPT = 20;
export const OUTCOMES_DAYS = 7;

export type OutcomeStatus = AckStatus | "expired";

/** An id the phone has dealt with and the server has not been told about yet. */
export type Unacked = {
  id: string;
  status: AckStatus;
  /** For an applied id: the cloud copy now holds it, so the ack may go (ADR 0002, section 4). */
  synced?: boolean;
};

/** Enough of an entry to name it on Conta after the server row and the entry may be gone. */
export type OutcomeLabel = {
  kind: DaybookEntry["kind"];
  /** The medicine, the health title or the event type, when the kind has one. */
  name?: string;
  start: string;
  /** A timer's end; null for an instant, and for a timer still running. */
  end: string | null;
  /** A timer (sleep, a feed, a timed custom entry) runs from `start` to `end`; an instant is a point. */
  timer: boolean;
};

export type Outcome = {
  id: string;
  status: OutcomeStatus;
  reason?: SkipReason;
  heard?: string;
  /** ISO time the phone recorded it. */
  at: string;
  label?: OutcomeLabel;
};

export type HeldBatch = { batchId: string; count: number };

/**
 * What this phone remembers about the assistant inbox (ADR 0002, section 7). It is not a
 * second log: only ids waiting to be acked, the last outcomes for Conta, and the batches
 * waiting for the parent. A parent who never used the inbox does not have the key.
 */
export type InboxRecord = {
  accountId: string;
  unacked: Unacked[];
  /** Newest first. At most 20, none older than 7 days. */
  outcomes: Outcome[];
  /** Batches over the auto-apply size, waiting on Conta. */
  held: HeldBatch[];
  /** Held batches the parent said yes to; kept while the server still has items of them. */
  confirmed: string[];
  /** Items on the server this phone has not dealt with: held, ahead of the clock, or not applied yet. */
  waiting: number;
  lastPullAt: string | null;
};

export function emptyInboxRecord(accountId: string): InboxRecord {
  return { accountId, unacked: [], outcomes: [], held: [], confirmed: [], waiting: 0, lastPullAt: null };
}

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

// Read by React through useSyncExternalStore, so every write tells it.
const listeners = new Set<() => void>();

export function subscribeInboxRecord(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === INBOX_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function notify() {
  for (const listener of listeners) listener();
}

/** The saved text, a stable value to compare between renders. */
export function inboxRecordSnapshot(): string | null {
  try {
    return localStorage.getItem(INBOX_KEY);
  } catch {
    return null;
  }
}

export function inboxRecordFromSnapshot(raw: string | null): InboxRecord | null {
  try {
    return raw === null ? null : parseInboxRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function loadInboxRecord(storage: StorageLike = defaultStorage()): InboxRecord | null {
  try {
    const raw = storage.getItem(INBOX_KEY);
    return raw === null ? null : parseInboxRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveInboxRecord(record: InboxRecord, storage: StorageLike = defaultStorage()): boolean {
  try {
    storage.setItem(INBOX_KEY, JSON.stringify({ v: 1, ...record }));
    notify();
    return true;
  } catch {
    return false;
  }
}

export function clearInboxRecord(storage: StorageLike = defaultStorage()): void {
  try {
    storage.removeItem(INBOX_KEY);
    notify();
  } catch {
    // Nothing to clear, or the browser refuses: the phone stays as it is.
  }
}

const OUTCOME_STATUSES: readonly string[] = ["applied", "skipped", "discarded", "expired"];
const ACK_STATUSES: readonly string[] = ["applied", "skipped", "discarded"];
const SKIP_REASONS: readonly string[] = [
  "in-log",
  "overlap",
  "open-sleep",
  "open-breast",
  "open-timer",
  "unknown-type",
  "invalid",
];
const KINDS: readonly string[] = ["sleep", "breast", "medicine", "diaper", "health", "custom"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseLabel(value: unknown): OutcomeLabel | undefined {
  if (!isRecord(value) || typeof value.kind !== "string" || !KINDS.includes(value.kind)) return undefined;
  if (typeof value.start !== "string") return undefined;
  return {
    kind: value.kind as OutcomeLabel["kind"],
    ...(typeof value.name === "string" ? { name: value.name } : {}),
    start: value.start,
    end: typeof value.end === "string" ? value.end : null,
    timer: value.timer === true,
  };
}

function parseOutcome(value: unknown): Outcome | null {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.at !== "string") return null;
  if (typeof value.status !== "string" || !OUTCOME_STATUSES.includes(value.status)) return null;
  const label = parseLabel(value.label);
  return {
    id: value.id,
    status: value.status as OutcomeStatus,
    ...(typeof value.reason === "string" && SKIP_REASONS.includes(value.reason)
      ? { reason: value.reason as SkipReason }
      : {}),
    ...(typeof value.heard === "string" ? { heard: value.heard } : {}),
    at: value.at,
    ...(label ? { label } : {}),
  };
}

export function parseInboxRecord(value: unknown): InboxRecord | null {
  if (!isRecord(value) || typeof value.accountId !== "string" || !value.accountId) return null;
  const list = (field: unknown) => (Array.isArray(field) ? field : []);
  const unacked: Unacked[] = [];
  for (const item of list(value.unacked)) {
    if (!isRecord(item) || typeof item.id !== "string") continue;
    if (typeof item.status !== "string" || !ACK_STATUSES.includes(item.status)) continue;
    unacked.push({
      id: item.id,
      status: item.status as AckStatus,
      ...(item.synced === true ? { synced: true } : {}),
    });
  }
  const held: HeldBatch[] = [];
  for (const item of list(value.held)) {
    if (!isRecord(item) || typeof item.batchId !== "string") continue;
    held.push({
      batchId: item.batchId,
      count: typeof item.count === "number" && item.count >= 0 ? Math.floor(item.count) : 0,
    });
  }
  return {
    accountId: value.accountId,
    unacked,
    outcomes: list(value.outcomes).flatMap((item) => parseOutcome(item) ?? []),
    held,
    confirmed: list(value.confirmed).filter((item): item is string => typeof item === "string"),
    waiting: typeof value.waiting === "number" && value.waiting >= 0 ? Math.floor(value.waiting) : 0,
    lastPullAt: typeof value.lastPullAt === "string" ? value.lastPullAt : null,
  };
}

/** The outcomes worth keeping at `nowMs`: the newest 20, none older than 7 days. */
export function trimOutcomes(outcomes: Outcome[], nowMs: number): Outcome[] {
  return outcomes
    .filter((outcome) => {
      const at = Date.parse(outcome.at);
      return Number.isNaN(at) || nowMs - at < OUTCOMES_DAYS * DAY_MS;
    })
    .slice(0, OUTCOMES_KEPT);
}

/** Puts `outcome` first, replacing an earlier outcome for the same id. */
export function withOutcome(record: InboxRecord, outcome: Outcome, nowMs: number): InboxRecord {
  const others = record.outcomes.filter((existing) => existing.id !== outcome.id);
  return { ...record, outcomes: trimOutcomes([outcome, ...others], nowMs) };
}

/** Changes how an earlier outcome ended, keeping what it said about the entry. */
export function reviseOutcome(
  record: InboxRecord,
  id: string,
  status: OutcomeStatus,
  at: string,
  nowMs: number,
): InboxRecord {
  const earlier = record.outcomes.find((outcome) => outcome.id === id);
  if (!earlier) return record;
  const revised: Outcome = { id, status, at };
  if (earlier.heard !== undefined) revised.heard = earlier.heard;
  if (earlier.label) revised.label = earlier.label;
  return withOutcome(record, revised, nowMs);
}

/** Sets the status an id will be acked with, adding it when it is new. */
export function withUnacked(record: InboxRecord, entry: Unacked): InboxRecord {
  return { ...record, unacked: [...record.unacked.filter((item) => item.id !== entry.id), entry] };
}

export function withoutUnacked(record: InboxRecord, ids: ReadonlySet<string>): InboxRecord {
  return { ...record, unacked: record.unacked.filter((item) => !ids.has(item.id)) };
}

/**
 * A Restore replaced the log, so the rows this phone applied are gone from it. They were
 * never acked, so the server still holds them: forgetting them here lets the next pull
 * apply them onto the restored log (ADR 0002, section 4).
 */
export function forgetApplied(record: InboxRecord): InboxRecord {
  return { ...record, unacked: record.unacked.filter((item) => item.status !== "applied") };
}

export function labelOf(
  entry: DaybookEntry,
  typeName: (typeId: string) => string | undefined,
): OutcomeLabel {
  switch (entry.kind) {
    case "sleep":
    case "breast":
      return { kind: entry.kind, start: entry.startedAt, end: entry.endedAt, timer: true };
    case "medicine":
      return { kind: "medicine", name: entry.name, start: entry.at, end: null, timer: false };
    case "diaper":
      return { kind: "diaper", start: entry.at, end: null, timer: false };
    case "health":
      return { kind: "health", name: entry.title, start: entry.at, end: null, timer: false };
    case "custom": {
      const name = typeName(entry.typeId);
      return entry.mode === "timer"
        ? {
            kind: "custom",
            ...(name ? { name } : {}),
            start: entry.startedAt,
            end: entry.endedAt,
            timer: true,
          }
        : { kind: "custom", ...(name ? { name } : {}), start: entry.at, end: null, timer: false };
    }
  }
}

function defaultStorage(): StorageLike {
  if (typeof localStorage === "undefined") {
    return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
  }
  return localStorage;
}
