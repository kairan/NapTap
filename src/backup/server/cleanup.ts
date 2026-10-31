import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cloudBackupEnabled } from "../flag.ts";
import { getStore } from "./index.ts";

function sameSecret(given: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(given ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * GET /api/cron/cleanup: the global expiry pass (login tokens, sessions, cooldown rows, inbox
 * items, tombstones, expiry notices, and accounts whose sign-in link was never opened: no
 * consent, no account). Vercel Cron hits this daily. Inbox rows are also swept on
 * access for the account being used; tokens and sessions are only removed here (an expired one
 * is refused when presented).
 *
 * With the cloud flag off the route does not exist (404), like every other route of the feature.
 * Protected by CRON_SECRET (Vercel sends `Authorization: Bearer $CRON_SECRET` when that
 * env var is set). Production refuses the request if the secret is missing, so the
 * route is never a public wipe.
 */
export async function cleanupRequest(request: Request): Promise<Response> {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  const secret = process.env.CRON_SECRET;
  if (process.env.NODE_ENV === "production" && !secret) {
    return new Response(null, { status: 401 });
  }
  if (secret && !sameSecret(request.headers.get("authorization"), secret)) {
    return new Response(null, { status: 401 });
  }
  const counts = await getStore().cleanupExpired(Date.now());
  return Response.json(counts, { headers: { "Cache-Control": "no-store" } });
}
