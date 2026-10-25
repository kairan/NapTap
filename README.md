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

The server half of [ADR 0001](docs/adr/0001-optional-cloud-backup.md): email sign-in and one snapshot per account at `/api/backup`. Nothing changes for a parent unless it is turned on.

- `NEXT_PUBLIC_CLOUD_BACKUP=1` turns it on at build or dev time. With it off, `/api/backup`, `/api/session` and `/api/auth/verify` return 404.
- `NAPTAP_BACKUP_DEV_FILE` is the JSON file the dev store keeps accounts and snapshots in (default `.data/backup-dev.json`, ignored by git). There is no hosted database yet.
- `NAPTAP_PUBLIC_URL` sets the origin used in sign-in links (default: the request's host).
- In development the sign-in link is printed in the server console; nothing is emailed.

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
- `npm run e2e` — Playwright smoke tests in Chromium against a production build (`next build` + `next start` on port 43124): each route loads without console errors, and a Sky entry survives a reload. First run: `npx playwright install chromium`.
