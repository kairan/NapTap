# NapTap

NapTap is a local-first baby care log in one Next.js app: **Daybook** at [`/`](http://localhost:43123/) (sleep, feeds, medicine, diaper, health, custom event types, a day journal and a week timeline).

`/sky` and `/daybook…` permanently redirect to `/` (any path after the first segment is dropped, not rewritten). The earlier classic Daybook screens and the Legacy NapTap tracker (`/legacy`) were removed; `/legacy` is now a 404. A log Legacy saved under `naptap.v1` stays in the browser's storage, but nothing reads it.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:43123](http://localhost:43123). The dev server listens on `0.0.0.0:43123`.

## What’s stored

The log lives in `localStorage` under `naptap.daybook.v1` on this origin. Clearing site data removes it. A missing or unreadable save starts from an empty log instead of crashing.

## Cloud backup (optional, off by default)

The server half of [ADR 0001](docs/adr/0001-optional-cloud-backup.md): email sign-in and one snapshot per account at `/api/backup`. The assistant inbox ([ADR 0002](docs/adr/0002-assistant-pending-inbox.md)) hangs on the same account. Nothing changes for a parent unless the flags are on at **build** time.

### Local development

- `NEXT_PUBLIC_CLOUD_BACKUP=1` turns on sign-in and `/api/backup`. With it off, those routes (and `/api/cron/cleanup`) return 404.
- `NEXT_PUBLIC_ASSISTANT_INBOX=1` turns on the assistant key and `/api/inbox` (also needs the backup flag).
- With no `DATABASE_URL`, the store is a JSON file (`NAPTAP_BACKUP_DEV_FILE`, default `.data/backup-dev.json`, ignored by git). In production a missing `DATABASE_URL` is an error, never a fallback to the file.
- In development the sign-in link is printed in the server console (and written to `NAPTAP_BACKUP_OUTBOX_FILE` when set, for e2e). Nothing is emailed unless **both** `RESEND_API_KEY` and `NAPTAP_EMAIL_FROM` are set.
- In development `NAPTAP_PUBLIC_URL` is optional (links use the request's host). In production it is required.

Copy `.env.example` to `.env.local` and uncomment what you need. **Keep production values out of `.env.local`**: `npm run dev` and `npm run e2e` read it, so a production `DATABASE_URL` or `RESEND_API_KEY` there makes them write real accounts and send real mail. (The e2e cloud server blanks `DATABASE_URL`, `RESEND_API_KEY`, `NAPTAP_EMAIL_FROM` and `CRON_SECRET`, but do not rely on that.) For the same reason, never run `vercel env pull` into `.env.local`.

### Production (Vercel + Neon + Resend)

The legal review of the health data (ADR 0001, Constraints) still gates turning the flags on in production. Everything below can be set up and tested first.

`scripts/go-live-wizard.sh` walks through steps 1–8 below and the go-live (#78): it opens each dashboard, runs the migration, sets the Vercel variables, checks a Preview smoke test and then turns the flag on. Run it from the repo root; it saves values to `.data/go-live.env` (git-ignored), not `.env.local`.

**EU residency has three parts, and all three must be set.** The data is stored by Neon, processed by Vercel Functions, and the sign-in email is sent by Resend.

1. **Neon (where it is stored).** In the Vercel dashboard: Integrations / Marketplace → Neon. Create the project in an **EU region** (Frankfurt, `aws-eu-central-1`, is the usual choice). The Marketplace default region is not something to trust: after creating the project, open the Neon console → project settings and **check the region**. The integration sets `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED`. Give `DATABASE_URL` to the **Production** environment only. Preview deployments get a Neon branch (or no database), never production data.
2. **Vercel Functions (where it is processed).** Functions otherwise default to a US region, and every query would cross the Atlantic. `vercel.json` pins `"regions": ["fra1"]` (Frankfurt, next to Neon). Check Project Settings → Functions after the first deploy, and change both together if you move the database.
3. **Resend (where the email is sent from).** Add a domain in Resend, **choose an EU region for it** (Ireland, at the time of writing; check the options in the dashboard) and verify the DNS records. In the domain's settings leave **open tracking and click tracking off**: click tracking rewrites the sign-in link through a redirect host, which puts a live credential in a third party's logs and can break the token.

Then:

4. **Migrate, then deploy.** Migrations are not run on deploy. Run them yourself, against the **unpooled** URL (Neon recommends it for DDL), with the URL given explicitly, because `npm run migrate` (tsx) reads no `.env` file:

   ```bash
   DATABASE_URL='postgres://…unpooled…' npm run migrate
   ```

   (`DATABASE_URL_UNPOOLED` works as well, and wins if both are set.) Paste the URL once from the Neon console; do not `vercel env pull` it into `.env.local`. Order: **migrate first, then deploy** a build that uses the new tables, and run it again after every new `migrations/*.sql`. It is safe to repeat: applied files are skipped, and two runs at once take a lock.
5. **Resend variables.** Set `RESEND_API_KEY` and `NAPTAP_EMAIL_FROM` (for example `NapTap <entrar@yourdomain>`). Production sends only when **both** are set; with a key and no sender it warns in the server log and sends nothing, and with neither it refuses and does not print the link.
6. **`NAPTAP_PUBLIC_URL` is required** wherever `NODE_ENV` is `production`, which includes Preview deployments: an `https://` origin with no path. Without it (or with anything else) requesting a sign-in link answers "unavailable" instead of building the emailed link from a request header.
7. **Cron.** Generate the secret with `openssl rand -hex 32` and set it as `CRON_SECRET`; Vercel then sends it as `Authorization: Bearer …`. Vercel runs crons on the **Production** deployment only. `vercel.json` hits `GET /api/cron/cleanup` daily to drop expired login tokens and sessions (a token is deleted when it is presented and a session that has expired is refused when presented, but the rows of every other expired one are only removed here), accounts whose sign-in link was never opened (no consent on record, an hour old, and nothing hanging off them: someone else's typed address is not kept, beyond about a day and an hour counting the daily run), cooldown rows, expired inbox items, tombstones and expiry notices older than 30 days. Inbox rows are also swept on access for the account being used. A missing `CRON_SECRET` shows up as a failing job (401) every day. The route is a 404 while the cloud flag is off.
8. **Test a real link before the flags go on.** Deploy a Preview with both flags on, a Neon branch as `DATABASE_URL`, the Resend variables and `NAPTAP_PUBLIC_URL` set to that Preview's own stable URL (a branch alias such as `https://naptap-git-<branch>-<team>.vercel.app`; a per-deployment URL changes on every deploy), and send yourself a sign-in link: it should arrive (not in spam), the link should be your own URL (not a tracking redirect), and opening it should sign you in. Only then set `NEXT_PUBLIC_CLOUD_BACKUP=1` (and `NEXT_PUBLIC_ASSISTANT_INBOX=1` for the inbox) as build-time variables on Production and redeploy.

## Scripts

- `npm run dev` — development server on port 43123
- `npm run check` — the quality gate: lint, typecheck, tests, then build, stopping at the first failure. Run it before calling work done; CI runs the same command. Uses `test:safe` when `systemd-run` is available and `CI` is unset, otherwise `test`. `next build` writes to `.next`, `next dev` to `.next/dev`, so it is safe to run while the dev server is up.
- `npm run lint` — ESLint
- `npm run typecheck` — generate Next.js route types, then `tsc --noEmit`
- `npm run prepare` — runs on `npm install`; installs the Husky git hooks. `.husky/pre-push` runs `npm run check` on each commit being pushed, in a temporary worktree when that commit is not your clean `HEAD` (`git push --no-verify` skips it). Claude Code also runs it through a Stop hook (`.claude/settings.json`, `scripts/claude-stop-gate.sh`) before finishing a turn that changed files. Run `npm install` once in each new git worktree so its hooks exist.
- `scripts/merge-pr.sh <pr-number>` — the only way to merge a PR: refuses non-`main` bases, drafts, conflicts, and CI that is missing, failed, cancelled, or skipped, then squash-merges and verifies the result (`--dry-run` stops before the merge). GitHub cannot enforce this on a private repo on the free plan.
- `npm run test` — Vitest once
- `npm run test:safe` — the same, inside a 6 GB memory limit (Linux with systemd). A test that prints a whole DOM when an assertion fails can eat all the RAM; this kills it at the limit instead of freezing the machine.
- `npm run test:watch` — Vitest in watch mode
- `npm run build` — production build
- `npm run migrate` — apply `migrations/*.sql` to the database in `DATABASE_URL_UNPOOLED` (or `DATABASE_URL`), which you pass explicitly (see Production, step 4). Exits with an error if neither is set (the JSON dev store needs no schema).
- `npm run test:postgres` — the store and inbox suites plus the concurrency tests on a real Postgres. Needs `NAPTAP_TEST_DATABASE_URL` (a local server, or a database named `*_test`; never `DATABASE_URL`). CI runs it on a `postgres:17` service container. Plain `npm test` runs the same suites on pg-mem only and skips the concurrency tests.
- `npm run e2e` — Playwright smoke tests in Chromium against a production build (`next build` + `next start` on port 43124): each route loads without console errors, and a Sky entry survives a reload. First run: `npx playwright install chromium`.
