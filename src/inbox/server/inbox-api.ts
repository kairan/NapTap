import "server-only";
import { json, sameOrigin } from "../../backup/server/backup-api.ts";
import { getStore } from "../../backup/server/index.ts";
import { currentAccount } from "../../backup/server/session.ts";
import { hashToken } from "../../backup/server/tokens.ts";
import { allTextStorable } from "../../lib/storable-text.ts";
import { assistantInboxEnabled } from "../flag.ts";
import { MAX_ACKS_PER_REQUEST, MAX_BODY_BYTES } from "../limits.ts";
import { parsePostBody } from "../parse.ts";
import type { Ack } from "../types.ts";

// Nothing in this file logs a request body, a `heard` phrase or the raw key (ADR 0002,
// section 9).

function isJson(request: Request): boolean {
  return request.headers.get("content-type")?.toLowerCase().startsWith("application/json") ?? false;
}

/** The body text, or null when it is over the cap. */
async function boundedText(request: Request): Promise<string | null> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return null;
  const text = await request.text();
  return new TextEncoder().encode(text).length > MAX_BODY_BYTES ? null : text;
}

function bearerKey(request: Request): string | null {
  const match = /^Bearer ([A-Za-z0-9_-]{1,200})$/i.exec(request.headers.get("authorization") ?? "");
  return match ? match[1] : null;
}

/**
 * POST /api/inbox  Authorization: Bearer <assistant key>  { items: [{ id, entry, heard? }] }
 * The assistant's only door. It answers 200 { items: [{ id, status }] } where `stored` means
 * queued for the phone, not in the log. There is no Origin check and no CORS: the caller is a
 * server, not a browser on this site.
 */
export async function postInboxRequest(request: Request): Promise<Response> {
  if (!assistantInboxEnabled()) return new Response(null, { status: 404 });
  const key = bearerKey(request);
  // The same 401 for a missing, wrong or revoked key, and for a deleted account.
  const account = key ? await getStore().accountForInboxKey(hashToken(key)) : null;
  if (!account) return json({}, 401);
  if (!isJson(request)) return json({}, 415);
  const text = await boundedText(request);
  if (text === null) return json({}, 413);
  const body = parsePostBody(text, Date.now());
  if (!body.ok) return json({}, body.status);

  const result = await getStore().postInbox(account.id, body.items, Date.now());
  if (result.ok) return json({ items: result.results });
  switch (result.reason) {
    case "conflict":
      return json({ id: result.id }, 409);
    case "full":
      return json({}, 413);
    case "no-account":
      return json({}, 401);
    case "rate":
      return Response.json(
        {},
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(Math.ceil(result.retryAfterMs / 1000)),
          },
        },
      );
  }
}

/**
 * GET /api/inbox: the pending items and the items that expired since the last read. It is
 * protected like GET /api/backup, by the session cookie and SameSite=Lax. It checks no
 * Origin: a browser sends none on a same-origin GET.
 */
export async function getInboxRequest(): Promise<Response> {
  if (!assistantInboxEnabled()) return new Response(null, { status: 404 });
  const account = await currentAccount();
  if (!account) return json({}, 401);
  return json(await getStore().listInbox(account.id, Date.now()));
}

type AckBody = { acks: Ack[]; expired: string[] };

function idList(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ACKS_PER_REQUEST) return null;
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== "string" || !id || id.length > 80) return null;
    ids.push(id);
  }
  return ids;
}

function parseAcks(text: string): AckBody | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || !allTextStorable(value)) return null;
  const { acks: list, expired: expiredList } = value as Record<string, unknown>;
  const expired = idList(expiredList);
  if (expired === null) return null;
  // `acks` may be empty only when the request just says which expiry notices were recorded.
  if (!Array.isArray(list) || list.length > MAX_ACKS_PER_REQUEST) return null;
  if (list.length === 0 && expired.length === 0) return null;
  const acks: Ack[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) return null;
    const { id, status } = item as Record<string, unknown>;
    if (typeof id !== "string" || !id || id.length > 80) return null;
    if (status !== "applied" && status !== "skipped" && status !== "discarded") return null;
    acks.push({ id, status });
  }
  return { acks, expired };
}

/**
 * POST /api/inbox/ack  { acks: [{ id, status }], expired?: [id] }
 * `expired` lists the expiry notices the phone has recorded, which the server then forgets.
 * A cookie write, so unlike the GET it checks Origin against Host and wants JSON, like
 * PUT /api/backup. An id the inbox no longer holds is not an error: a retry is a no-op.
 */
export async function ackInboxRequest(request: Request): Promise<Response> {
  if (!assistantInboxEnabled()) return new Response(null, { status: 404 });
  const account = await currentAccount();
  if (!account) return json({}, 401);
  if (!sameOrigin(request)) return json({}, 403);
  if (!isJson(request)) return json({}, 415);
  const text = await boundedText(request);
  if (text === null) return json({}, 413);
  const body = parseAcks(text);
  if (!body) return json({}, 400);
  return json({ acked: await getStore().ackInbox(account.id, body.acks, Date.now(), body.expired) });
}
