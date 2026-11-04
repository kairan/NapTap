import type { DaybookEntry } from "@/daybook/domain/types.ts";

/** What the phone tells the server about an item it has dealt with. */
export type AckStatus = "applied" | "skipped" | "discarded";

/** A tombstone also records an item that ran out of time. */
export type TombstoneStatus = AckStatus | "expired";

export type Ack = { id: string; status: AckStatus };

/** One item as the assistant sends it, after the inbox parser. */
export type ProposedItem = { id: string; entry: DaybookEntry; heard?: string };

/** One pending item as the phone receives it. */
export type PendingItem = ProposedItem & { batchId: string; createdAt: string };

/** An item that expired unacked, as the phone is told once. */
export type ExpiredItem = { id: string; heard?: string };

export type PostStatus = "stored" | "duplicate";
