import "server-only";
import { getStore } from "@/server";
import { isProduction } from "@/server/environment";
import type { ServerStore } from "@/server/store";
import { DAY_MS } from "@/inbox/limits";
import { OUTCOME_DAYS_KEPT, composeReport, dayOf, type Report } from "./outcomes.ts";

export type ReportStatus = "sent" | "quiet" | "unconfigured" | "failed";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
// Inside the cron's 60 s, next to the cleanup's own 40 s budget.
const RESEND_TIMEOUT_MS = 8_000;

/**
 * Sends the report to NAPTAP_ALERT_EMAIL through Resend, with the sender the sign-in email uses.
 * `key` makes a second run of the cron on the same day send nothing new. Logged on a failure: the
 * HTTP status or the error's name, as the sign-in mailer does.
 */
async function sendReport(report: Report, key: string): Promise<ReportStatus> {
  const to = process.env.NAPTAP_ALERT_EMAIL?.trim();
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NAPTAP_EMAIL_FROM;
  if (!to || !apiKey || !from) {
    // Counts only, so printing it in development is harmless, and it is how to see one locally.
    if (!isProduction()) console.warn(`[naptap] report (not emailed):\n${report.subject}\n${report.text}`);
    else console.warn("[naptap] NAPTAP_ALERT_EMAIL, RESEND_API_KEY or NAPTAP_EMAIL_FROM is not set, so the report was not sent");
    return "unconfigured";
  }
  try {
    const response = await fetch(RESEND_EMAILS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ from, to: [to], subject: report.subject, text: report.text }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
    if (response.ok) return "sent";
    console.warn(`[naptap] resend rejected the report (HTTP ${response.status})`);
  } catch (error) {
    console.warn(`[naptap] resend request for the report failed (${error instanceof Error ? error.name : "unknown"})`);
  }
  return "failed";
}

/**
 * The cron's report step: reads the last seven days of counts, emails what composeReport says,
 * and drops the days past OUTCOME_DAYS_KEPT. It never throws, so the cleanup after it still runs;
 * a report that fails is in the log, and the Monday summary not arriving says the same. The cron
 * passes the store it runs on.
 */
export async function runDailyReport(now: number, given?: ServerStore): Promise<ReportStatus> {
  try {
    const store = given ?? getStore();
    const rows = await store.outcomeCounts(dayOf(now - 7 * DAY_MS), dayOf(now - DAY_MS));
    await store.dropOutcomeCounts(dayOf(now - OUTCOME_DAYS_KEPT * DAY_MS));
    const report = composeReport(now, rows);
    if (!report) return "quiet";
    return await sendReport(report, `naptap-report-${dayOf(now)}`);
  } catch (error) {
    console.error("[naptap] the daily report failed:", error instanceof Error ? error.message : error);
    return "failed";
  }
}
