import type { SnapshotSummary } from "./snapshot.ts";
import type { BackupApi, GetResult, PutResult } from "./upload.ts";

export type Session =
  | { signedIn: false }
  | {
      signedIn: true;
      accountId: string;
      email: string;
      /** The assistant key's creation time, or null when it has none (ADR 0002). Never the key. */
      assistantKey: { createdAt: string } | null;
    };

/** The signed-in account, `{ signedIn: false }`, or null when the server cannot be reached. */
export async function fetchSession(): Promise<Session | null> {
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    if (!isRecord(body)) return null;
    if (body.signedIn === true && typeof body.accountId === "string" && typeof body.email === "string") {
      const key = body.assistantKey;
      const assistantKey =
        isRecord(key) && typeof key.createdAt === "string" ? { createdAt: key.createdAt } : null;
      return { signedIn: true, accountId: body.accountId, email: body.email, assistantKey };
    }
    return { signedIn: false };
  } catch {
    return null;
  }
}

/** Names the account the phone is linked to on a GET; a PUT carries it in its body. */
export const ACCOUNT_HEADER = "x-naptap-account";

// `401 { error: "wrong-account" }` and a plain 401 both mean "the session is not this account":
// the caller treats the phone as signed out of it and looks at who is signed in.
export const backupApi: BackupApi = {
  async put(request): Promise<PutResult> {
    try {
      const response = await fetch("/api/backup", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (response.status === 401) return { kind: "unauthorized" };
      const body: unknown = await response.json().catch(() => null);
      if (response.ok && isRecord(body) && isVersion(body.version)) {
        return { kind: "ok", version: body.version };
      }
      if (response.status === 409 && isRecord(body) && isVersion(body.version)) {
        return {
          kind: "conflict",
          version: body.version,
          hash: typeof body.hash === "string" ? body.hash : "",
          summary: summaryOf(body.summary),
        };
      }
      return { kind: "failed" };
    } catch {
      return { kind: "failed" };
    }
  },

  async get(accountId): Promise<GetResult> {
    try {
      const response = await fetch("/api/backup", {
        cache: "no-store",
        headers: { [ACCOUNT_HEADER]: accountId },
      });
      if (response.status === 401) return { kind: "unauthorized" };
      if (response.status === 404) return { kind: "none" };
      const body: unknown = await response.json().catch(() => null);
      if (
        response.ok &&
        isRecord(body) &&
        isVersion(body.version) &&
        typeof body.hash === "string" &&
        typeof body.body === "string"
      ) {
        return {
          kind: "ok",
          version: body.version,
          hash: body.hash,
          body: body.body,
          summary: summaryOf(body.summary),
        };
      }
      return { kind: "failed" };
    } catch {
      return { kind: "failed" };
    }
  },
};

function summaryOf(value: unknown): SnapshotSummary {
  if (!isRecord(value)) return { entryCount: 0, latestEntryAt: null, adjustedAges: 0 };
  return {
    entryCount: typeof value.entryCount === "number" ? value.entryCount : 0,
    latestEntryAt: typeof value.latestEntryAt === "string" ? value.latestEntryAt : null,
    // A server from before ADR 0010 sends none.
    adjustedAges: typeof value.adjustedAges === "number" ? value.adjustedAges : 0,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
