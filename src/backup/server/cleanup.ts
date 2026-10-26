import "server-only";
import { getStore } from "./index.ts";

/**
 * GET /api/cron/cleanup — global expiry pass (login tokens, sessions, inbox items,
 * tombstones). Vercel Cron hits this daily. Sweep-on-access still handles the account
 * being used, which the inbox needs so the phone can see `expired` notices.
 *
 * Protected by CRON_SECRET (Vercel sends `Authorization: Bearer $CRON_SECRET` when that
 * env var is set). Production refuses the request if the secret is missing, so the
 * route is never a public wipe.
 */
export async function cleanupRequest(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (process.env.NODE_ENV === "production" && !secret) {
    return new Response(null, { status: 401 });
  }
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  const counts = await getStore().cleanupExpired(Date.now());
  return Response.json(counts, { headers: { "Cache-Control": "no-store" } });
}
