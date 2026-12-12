---
status: accepted
date: 2026-11-04
---

# Count the server's outcomes in Postgres and email the operator a daily report

**Decision.** The server counts how its routes end, per UTC day, in one Postgres table (`outcome_counts`: day, route name, outcome, count). The daily cleanup cron reads yesterday's counts and, when any of them is a failure, emails the operator (`NAPTAP_ALERT_EMAIL`) through Resend. Every Monday it emails the week's counts even when nothing failed, so a Monday with no email means the check itself stopped. No tracing SDK, no metrics vendor, no browser telemetry.

## Context

The cloud copy went on in production on 2026-11-01. Several of its failures make no sound: Resend rejecting the sign-in email, the app-wide email cap reached, a missing `NAPTAP_PUBLIC_URL`, a Postgres error behind a 500. Each prints a `[naptap]` line in the function log, and the parent sees "unavailable" or a retry. Nobody watches the log, and on the Hobby plan Vercel keeps it for a short time.

The options looked at:

- **Vercel Custom Metrics and `@vercel/otel`.** The least code, and the data stays with a processor the privacy note already names. Querying custom metrics needs Observability Plus, which Hobby cannot buy (`vercel metrics` answers `payment_required`). Revisit if the project moves to Pro.
- **OpenTelemetry exported to an external backend** (a free tier in an EU region). Traces and dashboards, but a new processor of parents' requests, which the privacy note would have to name (and a legal review, which ADR 0001 dropped as a condition, would have to cover), and the sign-in token sits in a URL that HTTP spans record by default.
- **Counts in our own database, email through our own sender** (this decision). Free, no new processor, and it answers the question that matters at this size: did anything fail yesterday.

## What is counted

- Every request for a sign-in code, by how it ended (`SignInOutcome` in `src/alerts/outcomes.ts`), and every code verification attempt (`VerifyOutcome`).
- For the other routes, answers of 400 and above by status, and a throw as `error` (`counted()` in `src/alerts/record.ts`). Successes are not counted: an upload follows every save and the inbox pull runs every minute, and each count is a write.
- A failure is a throw, a 5xx, or a sign-in that could not send (`no-public-url`, `send-failed`, `cap-reached`), could not sign in (`db-error`, `session-error`), or hit the wrong-code lockout (`code-locked`). A 409 or a 401 is a phone doing its job.

`src/guards/routes.test.ts` fails a route under `src/app/api` that counts nothing.

## Consequences

- **No personal data.** A row names a route and an outcome. No address, account, network or log data, so the privacy note does not change. `src/guards/migrations.test.ts` lists the table as owned by no account.
- **Kept 35 days**, plus up to a day until the daily run drops them.
- **A database outage is the blind spot.** A count that cannot be stored is logged and lost, so a day the database is down reports only the failures counted around it. The Monday summary not arriving is the backstop for a cron that stops running.
- **One email a day at most.** The Resend idempotency key is the date, so a second run of the cron on the same day sends nothing new.
