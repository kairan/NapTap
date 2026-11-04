import type { DaybookEntry } from "@/daybook/domain/types.ts";
import type { Ack, ExpiredItem, PendingItem } from "./types.ts";

export type GetInboxResult =
  | { kind: "ok"; items: PendingItem[]; expired: ExpiredItem[] }
  | { kind: "unauthorized" }
  | { kind: "failed" };

export type AckResult = { kind: "ok" } | { kind: "unauthorized" } | { kind: "failed" };

export type InboxApi = {
  get(): Promise<GetInboxResult>;
  /** `expired`: the expiry notices this phone has recorded, which the server then forgets. */
  ack(acks: Ack[], expired?: string[]): Promise<AckResult>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pendingOf(value: unknown): PendingItem | null {
  if (!isRecord(value) || typeof value.id !== "string" || !isRecord(value.entry)) return null;
  if (typeof value.batchId !== "string" || typeof value.createdAt !== "string") return null;
  return {
    id: value.id,
    batchId: value.batchId,
    // The phone checks the entry again before it applies it (applyProposedEntry).
    entry: value.entry as unknown as DaybookEntry,
    ...(typeof value.heard === "string" ? { heard: value.heard } : {}),
    createdAt: value.createdAt,
  };
}

/** GET and ack on the session cookie. A 404 (inbox off) reads as failed: nothing to do. */
export const inboxApi: InboxApi = {
  async get() {
    try {
      const response = await fetch("/api/inbox", { cache: "no-store" });
      if (response.status === 401) return { kind: "unauthorized" };
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecord(body) || !Array.isArray(body.items)) return { kind: "failed" };
      const items = body.items.flatMap((item) => pendingOf(item) ?? []);
      const expired = (Array.isArray(body.expired) ? body.expired : []).flatMap((item): ExpiredItem[] =>
        isRecord(item) && typeof item.id === "string"
          ? [{ id: item.id, ...(typeof item.heard === "string" ? { heard: item.heard } : {}) }]
          : [],
      );
      return { kind: "ok", items, expired };
    } catch {
      return { kind: "failed" };
    }
  },

  async ack(acks, expired = []) {
    try {
      const response = await fetch("/api/inbox/ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(expired.length > 0 ? { acks, expired } : { acks }),
      });
      if (response.status === 401) return { kind: "unauthorized" };
      return response.ok ? { kind: "ok" } : { kind: "failed" };
    } catch {
      return { kind: "failed" };
    }
  },
};
