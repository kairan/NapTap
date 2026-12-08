import "server-only";
import { timingSafeEqual } from "node:crypto";
import { isProduction } from "./environment.ts";

/**
 * Whether a cron route may run: Vercel sends `Authorization: Bearer $CRON_SECRET` when the
 * variable is set. Production with no secret is refused, so a cron route is never public.
 */
export function cronAuthorization(request: Request): "ok" | "no-secret" | "wrong-bearer" {
  const secret = process.env.CRON_SECRET;
  if (isProduction() && !secret) return "no-secret";
  if (!secret) return "ok";
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? "ok" : "wrong-bearer";
}
