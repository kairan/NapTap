<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## How it works

Everything a parent logs lives in the browser. `LogProvider` (`src/naptap/storage/store.tsx`) holds the **log**, loaded from `localStorage` (`naptap.log.v1`) by `storage/storage.ts`, whose `parseLog` repairs or drops what it cannot read. A screen never edits the log itself: a tap calls `commit(recipe)`, and the recipe builds the next log with the pure functions in `domain/` (`log/`, one file per kind of entry; `quick-log.ts`: what a circle does). Each change answers a `Change` (`domain/change.ts`): the next log, nothing to do, or refused with the message to show. `commit` re-reads storage, runs the recipe, saves, and answers how it went; other tabs follow through `storage` events. Screens show views derived from the log (`domain/view.ts`, `domain/journal-layout.ts`, `domain/now-state.ts`).

Three optional layers hang off the log, each off unless its build flag is on: the **cloud copy** (`src/backup`, ADR 0001: one snapshot per account, never merged), the **assistant inbox** (`src/inbox`, ADR 0002: entries an outside assistant proposed, added through the same `commit`) and **reminders** (`src/reminders`, ADR 0012: settings in the log, sent as Web Push by a server schedule). Route Handlers in `src/app/api` stay thin over the route modules in each layer's `server/` and one store (`src/server/store.ts`): Postgres when `DATABASE_URL` is set, a JSON file otherwise outside production.

## Where code lives

- `src/naptap/domain` — pure logic: the types, the changes to the log (`log/`, `quick-log.ts`) and the views screens read; `time.ts` holds every date and duration helper. Most bugs are fixed here, with a test beside the file.
- `src/naptap/storage` — load, save, `commit`, `useLog()`.
- `src/naptap/today`, `day`, `routine`, `account`, `logger`, `event-type` — one folder per screen: **Hoje**, **Dia** (Diário and Semana), **Rotina**, **Conta**, the logger pages, the event type page. `app.tsx` and `shell.tsx` wire them to the bottom navigation.
- `src/naptap/ui` — widgets more than one screen uses; `src/naptap/design` — the `/design` board (`catalog.ts`: every component in every state, with when to use it).
- `src/naptap/i18n.ts` — every string, Portuguese and English.
- `src/naptap/tokens.css` — every design value; then one stylesheet per screen folder, in the order `src/naptap/stylesheets.ts` lists (ADR 0011).
- `src/backup`, `src/inbox`, `src/reminders` — phone side at the top, routes in `server/`. `src/server` — accounts, sign-in, sessions, mailer, cleanup, the store and migrations. `src/alerts` — outcome counts and the daily report (ADR 0006). `src/guards` — tests that check the codebase itself.
- `docs/adr` — decisions and their reasons. `docs/operations` — production setup. `docs/statecharts` — TLA+ models.

## Design

Read `DESIGN.md` before you build or change anything a parent sees: principles, when to use each component, motion and flows. `PRODUCT.md` and `GLOSSARY.md` hold what the product does and the words for it.

- **Reuse the components** on `/design` (`pnpm run dev`, then `/design`) with their own classes and states (`aria-pressed`, `data-running`, …). A new component, or a new state of one, goes on `/design` and into `DESIGN.md` in the same PR.
- **Take a token role first** (white alphas, ink, moon, lavender, glass, an activity colour); add a token to `tokens.css` only when none fits, and say why in the PR.
- **Look at it.** `pnpm run check` does not see UI. Run `pnpm run screenshots` before and after a UI change (every screen in all four skies, and each `/design` card, under `test-results/screenshots/`), read the images at phone size, fix what looks wrong, and attach the changed screens to the PR.

### Design skills

The [craft](https://github.com/diego3g/craft) skills live in `.agents/skills/` (`.claude/skills/` links them; `skills-lock.json` pins them). Before you design, review or change a UI, pick the skill:

- Design / create / redesign a page, screen, flow or element → craft
- "Options", "alternatives", "I don't like it" → craft-explore
- "Review", "refine", "make it better", or before showing your own design → craft-critique
- Tokens, a component, "audit" → craft-system (within `tokens.css` and `/design`)
- "Apply the guide changes to the code" → craft-sync (`tokens.css` is the code side)
- "What states are missing?" → craft-states
- Cut AI tells from interface copy → unslop-ui (fix copy in `i18n.ts`; leave `--surface` off)

`DESIGN.md` is their brief (its `## Product` section keeps craft from asking for setup). Where a craft default disagrees with `DESIGN.md`, `tokens.css` or `/design`, the project wins; craft's "draw" and "render" mean the `/design` board and `pnpm run screenshots`. Small edits the person described exactly: just make them. A stop means ending your turn with the question; never make a stop's decision for the person.

## Taste

- **Pure core, dumb screens.** A decision a screen makes (what a tap does, whether a time is allowed, what a row says) is a pure function under `domain/` or beside its screen, with a test.
- **Say it in the glossary's words.** Files, components and functions name what `GLOSSARY.md` names (`today/` for Hoje, `day/` for Dia); no new prefix or old screen name.
- **One file, one thing.** A second form or panel that grows past a screenful moves to its own file.
- **Comments say why**: a constraint, a quirk or an invariant the code cannot show. Not the name, the steps or the history.
- **Docs record decisions, not features.** A decision that crosses files goes in an ADR.

## Agent skills

- Issue tracker: GitHub issues on kairan/NapTap via `gh` (`docs/agents/issue-tracker.md`).
- Domain docs: single context, `GLOSSARY.md` and `docs/adr/` (`docs/agents/domain.md`).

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
- **Saved means stored as typed.** A form saves through a change that refuses, and shows the refusal instead of closing. A value the parent left alone is saved exactly as stored, even one the form would refuse if typed. A rule for what a parent may type belongs to the form and its change, not to `parseLog` or `entryProblem`, or stored entries stop loading.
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
