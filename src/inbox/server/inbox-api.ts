import "server-only";
import { Data, Effect } from "effect";
import { json, sameOrigin } from "../../backup/server/http.ts";
import { getStore } from "../../backup/server/index.ts";
import { respond, type Answers } from "../../backup/server/respond.ts";
import { currentAccount } from "../../backup/server/session.ts";
import { hashToken } from "../../backup/server/tokens.ts";
import { allTextStorable } from "../../lib/storable-text.ts";
import { assistantInboxEnabled } from "../flag.ts";
import { MAX_ACKS_PER_REQUEST, MAX_BODY_BYTES } from "../limits.ts";
import { parsePostBody } from "../parse.ts";
import type { Ack } from "../types.ts";

// Nothing in this file logs a request body, a `heard` phrase or the raw key (ADR 0002,
// section 9).

// One tagged error per way an inbox route ends without success, and one answer for each. The
// table is typed over the whole union: a tag added here without an answer fails tsc. Store and
// session calls go through Effect.promise, so a throw stays a defect and Next answers 500.
class FlagOff extends Data.TaggedError("FlagOff") {}
class NoKey extends Data.TaggedError("NoKey") {}
class NoSession extends Data.TaggedError("NoSession") {}
class CrossOrigin extends Data.TaggedError("CrossOrigin") {}
class UnsupportedMedia extends Data.TaggedError("UnsupportedMedia") {}
class TooLarge extends Data.TaggedError("TooLarge") {}
class TooManyItems extends Data.TaggedError("TooManyItems") {}
class BadRequest extends Data.TaggedError("BadRequest") {}
class Conflict extends Data.TaggedError("Conflict")<{ id: string }> {}
class Full extends Data.TaggedError("Full") {}
class NoAccount extends Data.TaggedError("NoAccount") {}
class RateLimited extends Data.TaggedError("RateLimited")<{ retryAfterMs: number }> {}

type InboxFailure =
  | FlagOff
  | NoKey
  | NoSession
  | CrossOrigin
  | UnsupportedMedia
  | TooLarge
  | TooManyItems
  | BadRequest
  | Conflict
  | Full
  | NoAccount
  | RateLimited;

const answers: Answers<InboxFailure> = {
  FlagOff: () => new Response(null, { status: 404 }),
  // The same 401 for a missing, wrong or revoked key, for a deleted account and for no session.
  NoKey: () => json({}, 401),
  NoSession: () => json({}, 401),
  CrossOrigin: () => json({}, 403),
  UnsupportedMedia: () => json({}, 415),
  TooLarge: () => json({}, 413),
  TooManyItems: () => json({}, 413),
  BadRequest: () => json({}, 400),
  Conflict: ({ id }) => json({ id }, 409),
  Full: () => json({}, 413),
  NoAccount: () => json({}, 401),
  RateLimited: ({ retryAfterMs }) =>
    Response.json(
      {},
      {
        status: 429,
        headers: { "Cache-Control": "no-store", "Retry-After": String(Math.ceil(retryAfterMs / 1000)) },
      },
    ),
};

function isJson(request: Request): boolean {
  return request.headers.get("content-type")?.toLowerCase().startsWith("application/json") ?? false;
}

/** The body text, or TooLarge when it is over the cap. */
const boundedText = (request: Request) =>
  Effect.gen(function* () {
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_BODY_BYTES) return yield* Effect.fail(new TooLarge());
    const text = yield* Effect.promise(() => request.text());
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return yield* Effect.fail(new TooLarge());
    return text;
  });

function bearerKey(request: Request): string | null {
  const match = /^Bearer ([A-Za-z0-9_-]{1,200})$/i.exec(request.headers.get("authorization") ?? "");
  return match ? match[1] : null;
}

const post = (request: Request) =>
  Effect.gen(function* () {
    if (!assistantInboxEnabled()) return yield* Effect.fail(new FlagOff());
    const key = bearerKey(request);
    if (!key) return yield* Effect.fail(new NoKey());
    const account = yield* Effect.promise(() => getStore().accountForInboxKey(hashToken(key)));
    if (!account) return yield* Effect.fail(new NoKey());
    if (!isJson(request)) return yield* Effect.fail(new UnsupportedMedia());
    const text = yield* boundedText(request);
    const body = parsePostBody(text, Date.now());
    if (!body.ok) return yield* Effect.fail(body.status === 413 ? new TooManyItems() : new BadRequest());

    const result = yield* Effect.promise(() => getStore().postInbox(account.id, body.items, Date.now()));
    if (result.ok) return json({ items: result.results });
    switch (result.reason) {
      case "conflict":
        return yield* Effect.fail(new Conflict({ id: result.id }));
      case "full":
        return yield* Effect.fail(new Full());
      case "no-account":
        return yield* Effect.fail(new NoAccount());
      case "rate":
        return yield* Effect.fail(new RateLimited({ retryAfterMs: result.retryAfterMs }));
    }
  });

/**
 * POST /api/inbox  Authorization: Bearer <assistant key>  { items: [{ id, entry, heard? }] }
 * The assistant's only door. It answers 200 { items: [{ id, status }] } where `stored` means
 * queued for the phone, not in the log. There is no Origin check and no CORS: the caller is a
 * server, not a browser on this site.
 */
export function postInboxRequest(request: Request): Promise<Response> {
  return respond(post(request), answers);
}

const list = Effect.gen(function* () {
  if (!assistantInboxEnabled()) return yield* Effect.fail(new FlagOff());
  const account = yield* Effect.promise(() => currentAccount());
  if (!account) return yield* Effect.fail(new NoSession());
  return json(yield* Effect.promise(() => getStore().listInbox(account.id, Date.now())));
});

/**
 * GET /api/inbox: the pending items and the items that expired since the last read. It is
 * protected like GET /api/backup, by the session cookie and SameSite=Lax. It checks no
 * Origin: a browser sends none on a same-origin GET.
 */
export function getInboxRequest(): Promise<Response> {
  return respond(list, answers);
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

const acknowledge = (request: Request) =>
  Effect.gen(function* () {
    if (!assistantInboxEnabled()) return yield* Effect.fail(new FlagOff());
    const account = yield* Effect.promise(() => currentAccount());
    if (!account) return yield* Effect.fail(new NoSession());
    if (!sameOrigin(request)) return yield* Effect.fail(new CrossOrigin());
    if (!isJson(request)) return yield* Effect.fail(new UnsupportedMedia());
    const text = yield* boundedText(request);
    const body = parseAcks(text);
    if (!body) return yield* Effect.fail(new BadRequest());
    const acked = yield* Effect.promise(() => getStore().ackInbox(account.id, body.acks, Date.now(), body.expired));
    return json({ acked });
  });

/**
 * POST /api/inbox/ack  { acks: [{ id, status }], expired?: [id] }
 * `expired` lists the expiry notices the phone has recorded, which the server then forgets.
 * A cookie write, so unlike the GET it checks Origin against Host and wants JSON, like
 * PUT /api/backup. An id the inbox no longer holds is not an error: a retry is a no-op.
 */
export function ackInboxRequest(request: Request): Promise<Response> {
  return respond(acknowledge(request), answers);
}
