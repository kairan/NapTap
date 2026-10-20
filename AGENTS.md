<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Agent skills

### Issue tracker

GitHub issues on [kairan/NapTap](https://github.com/kairan/NapTap); use `gh`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Gates

- Run `npm run check` (lint, typecheck, tests, build) before calling work done. Fix failures; never report done on a red check.
- `git push` runs it through the husky pre-push hook, and Claude Code runs it in a Stop hook. Do not bypass with `--no-verify`. Run `npm install` once in a new worktree so the hook exists.
- Merge only with `scripts/merge-pr.sh <pr-number>`. GitHub cannot block red merges on this plan, so the script refuses non-`main` bases, drafts, conflicts, and CI that is missing, failed, cancelled, or skipped. Stacked PRs: retarget to `main` (`gh pr edit <n> --base main`) before merging.
- CI also runs `npm run e2e` (Playwright smoke tests on the production build: `/`, `/sky`, `/legacy` load without console errors; a `/sky` entry survives a reload). Run it locally when you touch routes, storage or hydration.
- `npm run check` does not look at UI. For UI changes, run the app, look at it, and attach screenshots to the PR.
