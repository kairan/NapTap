# NapTap

NapTap is a local-first baby care log in one Next.js app at [`/`](http://localhost:43123/) (sleep, feeds, medicine, diaper, health, custom event types, a day journal and a week timeline).

`/sky…` permanently redirects to `/` (any path after the first segment is dropped, not rewritten). The earlier classic screens and the Legacy NapTap tracker (`/legacy`) were removed; their URLs are 404s. A log Legacy saved under `naptap.v1` stays in the browser's storage, but nothing reads it.

## Run locally

Needs [pnpm](https://pnpm.io) (the version is in `packageManager` in `package.json`).

```bash
pnpm install
pnpm run dev
```

Open [http://localhost:43123](http://localhost:43123). The dev server listens on `0.0.0.0:43123`.

## What’s stored

The log lives in `localStorage` under `naptap.log.v1` on this origin. Clearing site data removes it. A missing or unreadable save starts from an empty log instead of crashing.

## Cloud backup (optional, off by default)

The server half of [ADR 0001](docs/adr/0001-optional-cloud-backup.md): email sign-in and one snapshot per account at `/api/backup`. The assistant inbox ([ADR 0002](docs/adr/0002-assistant-pending-inbox.md)) hangs on the same account. Nothing changes for a parent unless the flags are on at **build** time.

Setting it up, in development and in production (Vercel, Neon, Resend, EU residency, migrations, cron): [docs/operations/cloud-backup.md](docs/operations/cloud-backup.md).

## Scripts

- `pnpm run dev` — development server on port 43123
- `pnpm run check` — the quality gate: lint, typecheck, tests, then build, stopping at the first failure. Run it before calling work done; the pre-push hook, the merge gate and the CI run on `main` all run the same command. Uses `test:safe` when `systemd-run` is available and `CI` is unset, otherwise `test`. `next build` writes to `.next`, `next dev` to `.next/dev`, so it is safe to run while the dev server is up.
- `pnpm run lint` — ESLint
- `pnpm run typecheck` — generate Next.js route types, then `tsc --noEmit`
- `pnpm run prepare` — runs on `pnpm install`; installs the Husky git hooks. `.husky/pre-push` runs `pnpm run check` on each commit being pushed, in a temporary worktree when that commit is not your clean `HEAD` (`git push --no-verify` skips it). Claude Code also runs it through a Stop hook (`.claude/settings.json`, `scripts/claude-stop-gate.sh`) before finishing a turn that changed files. Run `pnpm install` once in each new git worktree so its hooks exist.
- `scripts/merge-pr.sh <pr-number>` — the only way to merge a PR: refuses non-`main` bases, drafts and conflicts, runs `scripts/merge-gate.sh` on the PR head in this checkout (check, store tests when the branch touches the store, e2e, Lighthouse), then squash-merges and verifies the result (`--dry-run` stops before the merge). GitHub cannot enforce this on a private repo on the free plan.
- `pnpm run test` — Vitest once
- `pnpm run test:safe` — the same, inside a 6 GB memory limit (Linux with systemd). A test that prints a whole DOM when an assertion fails can eat all the RAM; this kills it at the limit instead of freezing the machine.
- `pnpm run test:watch` — Vitest in watch mode
- `pnpm run build` — production build
- `pnpm run migrate` — apply `migrations/*.sql` to the database in `DATABASE_URL_UNPOOLED` (or `DATABASE_URL`), which you pass explicitly (see [docs/operations/cloud-backup.md](docs/operations/cloud-backup.md), Production, step 4). Exits with an error if neither is set (the JSON dev store needs no schema).
- `pnpm run test:postgres` — the store and inbox suites plus the concurrency tests on a real Postgres. Needs `NAPTAP_TEST_DATABASE_URL` (a local server, or a database named `*_test`; never `DATABASE_URL`). The merge gate starts a `postgres:17` container itself when the branch touches the store (it needs `NAPTAP_TEST_DATABASE_URL` or a working Docker), and CI on `main` runs it on a service container. Plain `pnpm test` runs the same suites on pg-mem only and skips the concurrency tests.
- `pnpm run e2e` — Playwright in Chromium, on two servers. The smoke tests (`e2e/smoke.spec.ts`) run against a production build (`next build` + `next start` on port 43124): `/` loads without console errors, `/sky` redirects to it, `/legacy` and `/daybook` are 404s, so are `/sign-in`, `/privacidade` and the verify route while the cloud copy is off, an entry logged in the UI survives a reload, and a log saved under the old key name is moved. The cloud copy and assistant flows (`e2e/cloud.spec.ts`, `e2e/inbox.spec.ts`) run end to end against `next dev` with both flags on, on port 43125. First run: `pnpm exec playwright install chromium`.
