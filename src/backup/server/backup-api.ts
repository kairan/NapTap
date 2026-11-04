import "server-only";
import { parseDaybook } from "@/daybook/storage/storage.ts";
import { ACCOUNT_HEADER } from "../client.ts";
import { cloudBackupEnabled } from "../flag.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "../snapshot.ts";
import { getStore } from "./index.ts";
import { currentAccount } from "./session.ts";
import type { Backup } from "./store.ts";

const MAX_BODY_CHARS = 4 * 1024 * 1024;

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function summaryOf(body: string) {
  const state = parseDaybook(JSON.parse(body));
  return state ? summarizeSnapshot(snapshotOf(state)) : null;
}

function conflict(version: number, backup: Backup | null): Response {
  return json(
    { version, hash: backup?.bodyHash ?? null, summary: backup ? summaryOf(backup.body) : null },
    409,
  );
}

// The request must come from this site: a Route Handler gets no Origin check from Next.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// Which account the phone believes it is linked to. The session cookie can change under a
// tab (another tab signs out and into a different account), so every request says whom it is
// for, and the server refuses when that is not the session's account.
function wrongAccount(): Response {
  return json({ error: "wrong-account" }, 401);
}

type PutBody = { accountId: string; baseVersion: number; hash: string; body: string };

function parsePutBody(text: string): PutBody | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { accountId, baseVersion, hash, body } = value as Record<string, unknown>;
  if (typeof accountId !== "string" || accountId === "") return null;
  if (typeof baseVersion !== "number" || !Number.isSafeInteger(baseVersion) || baseVersion < 0) {
    return null;
  }
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) return null;
  if (typeof body !== "string") return null;
  return { accountId, baseVersion, hash, body };
}

/**
 * PUT /api/backup  { accountId, baseVersion, hash, body }
 * `accountId` is the account the phone is linked to: 401 `wrong-account` when the session is
 * another one, with nothing stored.
 * `baseVersion` is the version the phone last uploaded or restored; 0 when the account
 * has no backup yet. `body` is the snapshot text (snapshotJson) and `hash` is its hashState.
 */
export async function putBackupRequest(request: Request): Promise<Response> {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  const account = await currentAccount();
  if (!account) return json({}, 401);
  if (!sameOrigin(request)) return json({}, 403);
  // Nothing is stored for an account that has not agreed to the privacy note, whatever the phone
  // sends: the screen asks before the link, and this is the check that does not depend on it.
  if (!(await getStore().consentVersion(account.id))) return json({ error: "consent-required" }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({}, 415);
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_CHARS) return json({}, 413);
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return json({}, 413);
  const put = parsePutBody(text);
  if (!put) return json({}, 400);
  if (put.accountId !== account.id) return wrongAccount();

  let state;
  try {
    state = parseDaybook(JSON.parse(put.body));
  } catch {
    return json({}, 400);
  }
  if (!state || hashState(state) !== put.hash) return json({}, 400);

  const result = await getStore().putBackup(
    account.id,
    put.baseVersion,
    put.hash,
    snapshotJson(snapshotOf(state)),
    Date.now(),
  );
  if (result.ok) return json({ version: result.version });
  if ("noAccount" in result) return json({}, 401);
  return conflict(result.version, result.backup);
}

/**
 * GET /api/backup: the current snapshot, or 404 when the account has none yet. The phone sends
 * the account it is linked to in `x-naptap-account`; when it is there, it must be the session's
 * (401 `wrong-account`, no snapshot) and not empty (400).
 */
export async function getBackupRequest(request?: Request): Promise<Response> {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  const account = await currentAccount();
  if (!account) return json({}, 401);
  const expected = request?.headers.get(ACCOUNT_HEADER) ?? null;
  if (expected !== null) {
    if (expected === "") return json({}, 400);
    if (expected !== account.id) return wrongAccount();
  }
  const backup = await getStore().getBackup(account.id);
  if (!backup) return json({}, 404);
  return json({
    version: backup.version,
    hash: backup.bodyHash,
    body: backup.body,
    summary: summaryOf(backup.body),
  });
}
