# Cloud backup and assistant inbox: setup

The server half of [ADR 0001](../adr/0001-optional-cloud-backup.md): email sign-in and one snapshot per account at `/api/backup` (the event types and entries, not the baby's name or birth date: [ADR 0008](../adr/0008-baby-profile-stays-on-the-phone.md)). The assistant inbox ([ADR 0002](../adr/0002-assistant-pending-inbox.md)) hangs on the same account. Nothing changes for a parent unless the flags are on at **build** time.

## Local development

- `NEXT_PUBLIC_CLOUD_BACKUP=1` turns on sign-in and `/api/backup`. With it off, those routes (and `/api/cron/cleanup`) return 404.
- `NEXT_PUBLIC_ASSISTANT_INBOX=1` turns on the assistant key and `/api/inbox` (also needs the backup flag).
- With no `DATABASE_URL`, the store is a JSON file (`NAPTAP_BACKUP_DEV_FILE`, default `.data/backup-dev.json`, ignored by git). In production a missing `DATABASE_URL` is an error, never a fallback to the file.
- In development the sign-in link is printed in the server console (and written to `NAPTAP_BACKUP_OUTBOX_FILE` when set, for e2e). Nothing is emailed unless **both** `RESEND_API_KEY` and `NAPTAP_EMAIL_FROM` are set.
- In development `NAPTAP_PUBLIC_URL` is optional (links use the request's host). In production it is required, except on a Vercel Preview, where it falls back to the branch's own address (`VERCEL_BRANCH_URL`, set by the platform).

Copy `.env.example` to `.env.local` and uncomment what you need. **Keep production values out of `.env.local`**: `pnpm run dev` and `pnpm run e2e` read it, so a production `DATABASE_URL` or `RESEND_API_KEY` there makes them write real accounts and send real mail. (The e2e cloud server blanks `DATABASE_URL`, `RESEND_API_KEY`, `NAPTAP_EMAIL_FROM` and `CRON_SECRET`, but do not rely on that.) For the same reason, never run `vercel env pull` into `.env.local`.

## Production (Vercel + Neon + Resend)

The legal review of the health data (ADR 0001, Constraints) is not a condition for turning the flags on: the maintainer removed it on 6 November 2026, and it was not done (see ADR 0001, "Closing note"). Set everything below up and test it first.

**EU residency has three parts, and all three must be set.** The data is stored by Neon, processed by Vercel Functions, and the sign-in email is sent by Resend.

1. **Neon (where it is stored).** In the Vercel dashboard: Integrations / Marketplace → Neon. Create the project in an **EU region** (Frankfurt, `aws-eu-central-1`, is the usual choice). The Marketplace default region is not something to trust: after creating the project, open the Neon console → project settings and **check the region**. The integration sets `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED`. Give `DATABASE_URL` to the **Production** environment only. Preview deployments get a Neon branch (or no database), never production data.
2. **Vercel Functions (where it is processed).** Functions otherwise default to a US region, and every query would cross the Atlantic. `vercel.json` pins `"regions": ["fra1"]` (Frankfurt, next to Neon). Check Project Settings → Functions after the first deploy, and change both together if you move the database.
3. **Resend (where the email is sent from).** Add a domain in Resend, **choose an EU region for it** (Ireland, at the time of writing; check the options in the dashboard) and verify the DNS records. In the domain's settings leave **open tracking and click tracking off**: click tracking rewrites the sign-in link through a redirect host, which puts a live credential in a third party's logs and can break the token.

Then:

4. **Migrate, then deploy.** Migrations are not run on deploy. Run them yourself, against the **unpooled** URL (Neon recommends it for DDL), with the URL given explicitly, because `pnpm run migrate` (tsx) reads no `.env` file:

   ```bash
   DATABASE_URL='postgres://…unpooled…' pnpm run migrate
   ```

   (`DATABASE_URL_UNPOOLED` works as well, and wins if both are set.) Paste the URL once from the Neon console; do not `vercel env pull` it into `.env.local`. Order: **migrate first, then deploy** a build that uses the new tables, and run it again after every new `migrations/*.sql`. It is safe to repeat: applied files are skipped, and two runs at once take a lock.
5. **Resend variables.** Set `RESEND_API_KEY` and `NAPTAP_EMAIL_FROM` (for example `NapTap <entrar@yourdomain>`). Production sends only when **both** are set; with a key and no sender it warns in the server log and sends nothing, and with neither it refuses and does not print the link.
6. **`NAPTAP_PUBLIC_URL` is required on Production**: an `https://` origin with no path. Without it (or with anything else) requesting a sign-in link answers "unavailable" instead of building the emailed link from a request header. Leave it unset on **Preview**: each branch has its own address, and a Preview without the variable links to its branch alias (`https://` + `VERCEL_BRANCH_URL`), which the platform sets, not the request. One value for every Preview would send each sign-in to the wrong branch, where the session cookie is not.
7. **Cron.** Generate the secret with `openssl rand -hex 32` and set it as `CRON_SECRET`; Vercel then sends it as `Authorization: Bearer …`. Vercel runs crons on the **Production** deployment only. `vercel.json` hits `GET /api/cron/cleanup` daily to drop expired login tokens and sessions (a token is deleted when it is presented and a session that has expired is refused when presented, but the rows of every other expired one are only removed here), accounts whose sign-in link was never opened (no consent on record, an hour old, and nothing hanging off them: someone else's typed address is not kept, beyond about a day and an hour counting the daily run), cooldown rows, expired inbox items, tombstones and expiry notices older than 30 days. Inbox rows are also swept on access for the account being used. A missing `CRON_SECRET` shows up as a failing job (401) every day. The route is a 404 while the cloud flag is off.
8. **Test a real link before the flags go on.** Deploy a Preview with both flags on, a Neon branch as `DATABASE_URL` (a **schema-only** branch: a full branch copies production's accounts and backups), and the Resend variables, all set for every Preview, and send yourself a sign-in link: it should arrive (not in spam), the link should be your own URL (not a tracking redirect), and opening it should sign you in. Only then set `NEXT_PUBLIC_CLOUD_BACKUP=1` (and `NEXT_PUBLIC_ASSISTANT_INBOX=1` for the inbox) as build-time variables on Production and redeploy.
9. **Daily report** ([ADR 0006](../adr/0006-outcome-counts-and-daily-report.md)). Run `pnpm run migrate` for `004_outcome_counts.sql`, then set `NAPTAP_ALERT_EMAIL` (Production only) to the address that should hear about failures. The cron then emails it, through the Resend sender above, when yesterday had a failure (a 5xx, a thrown error, a sign-in email that could not be sent, the app-wide cap), and every Monday with the week's counts. With the address, the key or the sender missing, the report is not sent and the cron's answer says `"report": "unconfigured"`. **No Monday email means the check is not running**: open the cron job in Vercel.
