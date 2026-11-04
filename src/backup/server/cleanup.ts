import "server-only";
import { timingSafeEqual } from "node:crypto";
import { recordOutcome } from "@/alerts/record";
import { runDailyReport } from "@/alerts/report";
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
 * is refused when presented). Before the sweep it sends the operator yesterday's report (ADR 0006).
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
  const now = Date.now();
  // First, and it never throws: yesterday's report must not wait on, or die with, today's sweep.
  const report = await runDailyReport(now);
  let counts;
  try {
    counts = await getStore().cleanupExpired(now);
  } catch (error) {
    // Counted for tomorrow's report; the throw still fails the job in Vercel's list.
    await recordOutcome("cron.cleanup", "error", now);
    throw error;
  }
  return Response.json({ ...counts, report }, { headers: { "Cache-Control": "no-store" } });
}
