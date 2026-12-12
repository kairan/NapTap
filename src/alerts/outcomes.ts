import { DAY_MS } from "@/inbox/limits";
import type { OutcomeCount } from "@/server/store";

/** The server routes whose outcomes are counted (ADR 0006). */
export type CountedName =
  | "signin.request"
  | "signin.verify"
  | "session.get"
  | "backup.get"
  | "backup.put"
  | "inbox.get"
  | "inbox.post"
  | "inbox.ack"
  | "cron.cleanup"
  | "reminders.put"
  | "reminders.delete"
  | "cron.reminders";

/** Every way a request for a sign-in code ends, finer than the answer the screen gets. */
export type SignInOutcome =
  | "sent"
  // The address asked a moment ago: the answer is "sent", and nothing is sent.
  | "cooldown"
  | "locked"
  | "invalid-email"
  | "consent-required"
  | "no-public-url"
  | "ip-limit"
  | "cap-reached"
  | "send-failed"
  | "error";

export type VerifyOutcome = "signed-in" | "code-failed" | "code-locked" | "ip-limit" | "db-error" | "session-error";

/** How many days of counts are kept: the weekly report reads seven, and a month is for looking back. */
export const OUTCOME_DAYS_KEPT = 35;

/**
 * The UTC day of an instant. The counts are for the operator, not a parent's day, and the cron
 * runs at a fixed UTC hour, so a UTC day is what "yesterday" means in the report.
 */
export function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// What the operator must hear about the next morning: the server broke, a setting is missing,
// the app-wide email cap stopped every sign-in, or an account hit the wrong-code lockout. A 409
// or a 401 is a phone doing its job.
const FAILURES: Partial<Record<CountedName, ReadonlySet<string>>> = {
  "signin.request": new Set(["no-public-url", "send-failed", "cap-reached"]),
  "signin.verify": new Set(["code-locked", "db-error", "session-error"]),
  "cron.reminders": new Set(["push-failed", "prune-failed", "counts-prune-failed"]),
};

export function isFailure(name: string, outcome: string): boolean {
  if (outcome === "error" || /^5\d\d$/.test(outcome)) return true;
  return FAILURES[name as CountedName]?.has(outcome) ?? false;
}

export type Report = { subject: string; text: string };

function line(row: { name: string; outcome: string; count: number }): string {
  return `  ${row.name} ${row.outcome}: ${row.count}`;
}

function totals(rows: OutcomeCount[]): { name: string; outcome: string; count: number }[] {
  const sums = new Map<string, { name: string; outcome: string; count: number }>();
  for (const row of rows) {
    const key = `${row.name} ${row.outcome}`;
    const sum = sums.get(key) ?? { name: row.name, outcome: row.outcome, count: 0 };
    sum.count += row.count;
    sums.set(key, sum);
  }
  return [...sums.values()].sort((a, b) => a.name.localeCompare(b.name) || a.outcome.localeCompare(b.outcome));
}

/**
 * The email the daily cron sends, or null when there is nothing to say. Yesterday's failures, any
 * day; every Monday, the week's counts too, even when nothing failed, so that a Monday with no
 * email means the check itself stopped.
 */
export function composeReport(now: number, rows: OutcomeCount[]): Report | null {
  const yesterday = dayOf(now - DAY_MS);
  const weekStart = dayOf(now - 7 * DAY_MS);
  const failures = rows.filter((row) => row.day === yesterday && isFailure(row.name, row.outcome));
  const weekly = new Date(now).getUTCDay() === 1;
  if (failures.length === 0 && !weekly) return null;

  const failed = failures.reduce((sum, row) => sum + row.count, 0);
  const text: string[] = [];
  if (failures.length > 0) {
    text.push(`Failures on ${yesterday} (UTC):`, ...failures.map(line), "");
  }
  if (weekly) {
    const week = totals(rows.filter((row) => row.day >= weekStart && row.day <= yesterday));
    text.push(
      `Everything counted from ${weekStart} to ${yesterday} (UTC):`,
      ...(week.length > 0 ? week.map(line) : ["  nothing"]),
      "",
      "This summary comes every Monday. If one does not arrive, the daily check is not running: look at the cron job in Vercel.",
      "",
    );
  }
  text.push(
    "Routes count only answers of 400 and above; sign-in counts every request. The numbers are all that is kept: no address, account or log data.",
  );
  const subject =
    failed > 0
      ? `NapTap: ${failed} ${failed === 1 ? "failure" : "failures"} on ${yesterday}`
      : `NapTap: weekly summary to ${yesterday}, no failures yesterday`;
  return { subject, text: text.join("\n") };
}
