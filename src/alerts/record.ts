import "server-only";
import { cloudBackupEnabled } from "@/backup/flag";
import { remindersEnabled } from "@/reminders/flag";
import { getStore } from "@/server";
import type { ServerStore } from "@/server/store";
import { dayOf, type CountedName } from "./outcomes.ts";

/**
 * Counts one outcome for today. It never throws and never fails the request it counts: a count
 * that cannot be stored (the database is the thing that broke) is logged and lost. With the cloud
 * flag and the reminders flag off there is no store to count in. A route program passes the store it runs on.
 */
export async function recordOutcome(
  name: CountedName,
  outcome: string,
  now = Date.now(),
  store?: ServerStore,
): Promise<void> {
  if (!cloudBackupEnabled() && !remindersEnabled()) return;
  try {
    await (store ?? getStore()).countOutcome(dayOf(now), name, outcome);
  } catch (error) {
    console.error(`[naptap] could not count ${name} ${outcome}:`, error instanceof Error ? error.message : error);
  }
}

/**
 * A Route Handler that counts its answers of 400 and above by status, and a throw as "error"
 * (rethrown, so Next still answers 500). Successes are not counted: an upload after every save and
 * an inbox pull every minute would write a row each, and the report is about what went wrong.
 */
export function counted<A extends unknown[]>(
  name: CountedName,
  handler: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args) => {
    let response: Response;
    try {
      response = await handler(...args);
    } catch (error) {
      await recordOutcome(name, "error");
      throw error;
    }
    if (response.status >= 400) await recordOutcome(name, String(response.status));
    return response;
  };
}
