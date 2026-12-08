<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Design

- **Reuse the components** on `/design` (`pnpm run dev`, then `/design`) with their own classes and states (`aria-pressed`, `data-running`, …). A new component, or a new state of one, goes on `/design` in the same PR.
- **Take a token role first** (white alphas, ink, moon, lavender, glass, an activity colour); add a token to `tokens.css` only when none fits, and say why in the PR.
- **Look at it.** `pnpm run check` does not see UI. Run `pnpm run screenshots` before and after a UI change (every screen in all four skies, and each `/design` card, under `test-results/screenshots/`), read the images at phone size, fix what looks wrong, and attach the changed screens to the PR.

## Taste

- **Pure core, dumb screens.** A decision a screen makes (what a tap does, whether a time is allowed, what a row says) is a pure function under `domain/` or beside its screen, with a test.
- **Say it in the product's words.** Files, components and functions name what the product names (`today/` for Hoje, `day/` for Dia); no new prefix or old screen name.
- **One file, one thing.** A second form or panel that grows past a screenful moves to its own file.
- **Comments say why**: a constraint, a quirk or an invariant the code cannot show. Not the name, the steps or the history.
- **Docs record decisions, not features.** A decision that crosses files goes in an ADR.

## Gates

- `pnpm run check` (lint, typecheck, tests, build) is green before work is done. The pre-push hook and Claude Code's Stop hook run it; run `pnpm install` once in a new worktree so the hook exists.
- Touching routes, storage, hydration, `src/backup`, `src/inbox` or `src/reminders`: run `pnpm run e2e` yourself. Touching a store method: `pnpm run test:postgres` (needs `NAPTAP_TEST_DATABASE_URL` or Docker).
- Merge only with `scripts/merge-pr.sh <n>`, and never skip hooks with `--no-verify` (Claude Code's tool hook refuses both).
- CI runs only on `main`, after a merge. A red run there is a bug in the merge gate: fix it and say what the gate missed.

## Review rules

What no lint, type or guard can see, from past review findings. Check your diff against each.

- **Settle with a message.** A rejected action or fetch shows its failure (the busy flag in `finally` is linted).
- **Write at write time.** After an `await`, re-read what you change; storage another tab writes goes under the same Web Lock (`src/backup/lock.ts`).
- **Survive the screen.** State that must outlive a screen (a one-time secret, an in-flight call) lives above it. Test leaving and coming back mid-call.
- **Second tap, second tab.** For each action, ask what a second tap does while the first is out, and what a second tab does. Disable the button and test both.
- **Success after the effect.** Answer ok once the send or store happened; on failure release what the attempt claimed (cooldown, lock) so the retry works.
- **Answer the question that was asked.** A tap that answers a question (Copy, Restore, Keep) re-reads under the lock what it was about, and stands down when another tab changed it.
- **A clear waits for the writers that can undo it**: take the lock of every tab that writes the record back, one at a time, backup before inbox.
- **Refuse, do not repair.** Input the store cannot hold is a 400; a change to the log returns `refused(problem)`. No rounding, clamping, trimming or cutting behind the caller's back (form draft parsers may trim).
- **Saved means stored as typed.** A form saves through a change that refuses, and shows the refusal instead of closing. A value the parent left alone is saved exactly as stored, even one the form would refuse if typed.
- **A day is midnight to midnight.** Local days run 23 to 25 hours. Track minutes come from the wall clock (`minuteOfDay`), lengths and labels from the real instants. Test 2026-03-29 and 2026-10-25 in Europe/Lisbon.
- **A control that flips in place** (Dormir agora → Acordou, Iniciar → Parar) asks `useFlipTap()` first, under a `FlipTapScope`; test a double tap with a fake clock.
- **Clear the last attempt's notices first**, at the top of the handler, before any early return.
- **A choice names what each side loses**: new cloud-copy data shows on the choice and restore screens.
- **Every answer has an exit**: a new call uses `Remote<T>` (`domain/remote.ts`) so its error has a retry.
- **Server:** an outside id never keys a plain object (prefix it or use a `Map`); a request names its account and the server refuses another session's; a new session cookie deletes the old session; rows for unproven addresses expire; a row anyone can make with no account is capped per network too; a changed store method gets a case in `postgres-real.test.ts`.
- **A checked rule can fail.** A TLA+ invariant that names a guard is listed in its spec's `mutations.txt` (`pnpm run tlc:mutate`).
- **e2e:** while `page.route` holds a form POST, do not `page.evaluate` or use locators; let the page note what it saw in `sessionStorage` and read it after (`e2e/cloud.spec.ts`).

When you fix a review finding, ask whether a test or a lint can see it: put it in `src/guards/` or `eslint.config.mjs` (pin a lint with an example in `src/guards/lint-rules.test.ts`); only if neither can, add a line here.

## Cursor Cloud

The environment's `start` runs `pnpm run dev` on `0.0.0.0:43123` unless it already answers; reuse it. `pnpm run e2e` serves a production build on 43124, so it runs beside the dev server.
