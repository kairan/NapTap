import "server-only";
import { timingSafeEqual } from "node:crypto";
import { Data, Effect, type Layer } from "effect";
import { recordOutcome } from "@/alerts/record";
import { runDailyReport } from "@/alerts/report";
import { cloudBackupEnabled } from "../backup/flag.ts";
import { isProduction } from "./environment.ts";
import { json } from "./http.ts";
import { respond, type Answers } from "./respond.ts";
import { Store } from "./services.ts";
import type { ServerStore } from "./store.ts";

class NoSecret extends Data.TaggedError("NoSecret") {}
class WrongBearer extends Data.TaggedError("WrongBearer") {}

type CleanupFailure = NoSecret | WrongBearer;

const answers: Answers<CleanupFailure> = {
  NoSecret: () => new Response(null, { status: 401 }),
  WrongBearer: () => new Response(null, { status: 401 }),
};

function sameSecret(given: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(given ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const clean = (request: Request) =>
  Effect.gen(function* () {
    const secret = process.env.CRON_SECRET;
    if (isProduction() && !secret) return yield* Effect.fail(new NoSecret());
    if (secret && !sameSecret(request.headers.get("authorization"), secret)) {
      return yield* Effect.fail(new WrongBearer());
    }
    const store = yield* Store;
    const now = Date.now();
    // First, and it never throws: yesterday's report must not wait on, or die with, today's sweep.
    const report = yield* Effect.promise(() => runDailyReport(now, store));
    const counts = yield* Effect.promise(() => sweep(store, now));
    return json({ ...counts, report });
  });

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
 * route is never a public wipe. In production without DATABASE_URL the services cannot be built
 * and it rejects (500) before the bearer is read.
 */
export function cleanupRoute(services: Layer.Layer<Store>) {
  return (request: Request) => respond({ enabled: cloudBackupEnabled, services }, clean(request), answers);
}

// Plain async on purpose (ADR 0004): a throw is counted for tomorrow's report and rethrown, so it
// still fails the job in Vercel's list. Observing a defect inside Effect would be a second style.
async function sweep(store: ServerStore, now: number) {
  try {
    return await store.cleanupExpired(now);
  } catch (error) {
    await recordOutcome("cron.cleanup", "error", now, store);
    throw error;
  }
}
