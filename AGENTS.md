<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## How it works

Everything a parent logs lives in the browser. `LogProvider` (`src/naptap/storage/store.tsx`) holds the **log**, loaded from `localStorage` (`naptap.log.v1`) by `storage/storage.ts`, whose `parseLog` repairs or drops what it cannot read. A screen never edits the log itself: a tap calls `commit(recipe)`, and the recipe builds the next log with the pure functions in `domain/` (`log/`, one file per kind of entry: open a sleep, stop a feed, save an entry; `quick-log.ts`: what a circle does, and which form to open, if any). Each change answers a `Change` (`domain/change.ts`): the next log, nothing to do, or refused with the message to show. A change refuses input it cannot hold instead of fitting it. `commit` (`LogProvider`'s, in `storage/store.tsx`) re-reads storage, runs the recipe through `commitState` (`storage/commit.ts`), saves, answers how it went (saved, unchanged, refused or storage), and other tabs follow through `storage` events. Screens show views derived from the log (`domain/view.ts`, `domain/journal-layout.ts`, `domain/now-state.ts`).

Three optional layers hang off the log, each off unless its build flag is on, and none changes that path. The **cloud copy** (`src/backup`, ADR 0001) uploads a snapshot after each change and restores it on a new phone; the server keeps one snapshot per account and never merges. The **assistant inbox** (`src/inbox`, ADR 0002) pulls entries an outside assistant proposed and adds them through the same `commit` (`src/inbox/apply.ts`, which keeps the assistant's id so a second pull sees the entry is already there). **Reminders** (`src/reminders`, ADR 0012) live in the log as settings; the phone turns them into a list of upcoming notifications and sends it, with its Web Push subscription and no account, and a schedule on the server sends what is due. On the server, the Route Handlers in `src/app/api` stay thin over route modules (`src/backup/server`, `src/inbox/server`, `src/reminders/server`, and sign-in in `src/server`) and one store (`src/server/store.ts`, with the inbox's part in `src/inbox/server/inbox-store.ts` and the reminders' in `src/reminders/server/reminder-store.ts`): Postgres whenever `DATABASE_URL` is set, a JSON file when it is unset outside production (development and tests); in production a missing one is an error.

## Where code lives

- `src/app` — Next.js routes. `page.tsx` renders the whole app; `api/` holds the backup, inbox, session and cron routes; `sky-redirects.ts` sends the old `/sky` URL home.
- `src/naptap/domain` — pure logic, no React: the types, the changes a parent makes to the log (`log/`, `quick-log.ts`), and the views screens read. Most bugs are fixed here, with a test beside the file.
- `src/naptap/storage` — load, save and `commit`; the `useLog()` hook.
- `src/naptap/today`, `day`, `routine`, `account`, `logger`, `event-type` — one folder per screen: **Hoje** (Início), **Dia** (Diário and Semana), **Rotina**, **Conta** (with the shadcn `button.tsx` its one user needs), the logger pages that log or edit an entry, and the event type page. `app.tsx` and `shell.tsx` at the root wire them together with the bottom navigation.
- Stylesheets (ADR 0011) — `tokens.css` first (every colour, type, space, radius, shadow and motion value, and nowhere else), then one per screen folder (`today/today.css`, …), `ui/ui.css` for shared widgets (and `ui/sleep-kind.css` for a sleep's glyph and tag), `shell.css` for the root, the skies and the nav, and `contrast.css` last. `src/app/layout.tsx` imports them in the order `src/naptap/stylesheets.ts` lists; tests read them through that list. Every class is `naptap-<word>`, except the few that paint the sky (`sky-*`).
- `src/naptap/design` — the `/design` board: every component in every state and sky, with when to use it (`catalog.ts`). It runs in development, or in a build with `NEXT_PUBLIC_DESIGN_PAGE=1`; elsewhere it is a 404.
- `src/naptap/ui` — widgets more than one screen uses (sheets, glyphs, colours, focus).
- `src/naptap/domain/time.ts` — every date and duration helper (days, clocks, `datetime-local` values, ages).
- `src/naptap/i18n.ts` — every string, Portuguese and English. Copy goes through `t()` and `fill()`.
- `src/backup`, `src/inbox`, `src/reminders` — the cloud copy, the assistant inbox and reminders: phone side at the top of each folder, their routes in `server/`. The reminders' service worker is `public/sw.js`. The cloud copy's hook is two: `use-cloud-copy.ts` follows the session, the link plan and the uploads; `use-cloud-answers.ts` runs the parent's answers.
- `src/server` — what all three stand on: accounts, sign-in, sessions, the mailer, the daily cleanup and the one store (JSON file or Postgres, migrations). `backup` is the cloud copy's implementation name (GLOSSARY.md).
- `src/alerts` — the server's outcome counts and the operator's daily report (ADR 0006).
- `src/motion` — the shared animation pieces. `src/guards` — tests that check the codebase itself (copy, routes, button fonts, tokens, DESIGN.md, lint rules, the merge gate, test time limits, the real-Postgres cases, the shape below).
- `docs/adr` — decisions and their reasons. `docs/operations` — production setup. `docs/statecharts` — the TLA+ model of a sleep.

## Design

Read `DESIGN.md` before you build or change anything a parent sees. It holds the principles, when to use each component, the motion and the flows; `PRODUCT.md` and `GLOSSARY.md` hold what the product does and the words for it.

- **Reuse the components.** Build a screen from the ones in `DESIGN.md` and on `/design` (`pnpm run dev`, then `/design`), with their own classes and states (`.naptap-button`, `.naptap-button-primary`, `aria-pressed`, `data-running`, …). A new component, or a new state of one, goes on `/design` (`src/naptap/design/`) and into `DESIGN.md` in the same PR.
- **Values come from `src/naptap/tokens.css`.** No colour, px font size, weight, line height, letter spacing, radius, padding, margin, gap, shadow, duration or easing anywhere else, and no Tailwind type, space or radius class on a Sky component: `src/guards/tokens.test.ts` refuses them. Take a role first (white alphas, ink, moon, lavender, glass, an activity colour); add a token only when none fits, under its family, and say why in the PR. Springs come from `src/motion/springs.ts`.
- **Look at it with Playwright.** `pnpm run screenshots` writes every screen in all four skies to `test-results/screenshots/`, and each `/design` card to `test-results/screenshots/design/` (frozen clock, the sample day, reduced motion; narrow it with `--grep`). Run it before and after a UI change, read the images at phone size, fix what looks wrong, and attach the before and after of each changed screen to the PR. Check more contrast and reduced motion too when the change touches them.
- **Keep the docs true.** `src/guards/design-doc.test.ts` fails when `DESIGN.md` names a token or a file that is gone, or its frontmatter differs from `tokens.css`. Change the doc in the same PR as the code.

### Design skills

The [craft](https://github.com/diego3g/craft) skills live in `.agents/skills/` (Cursor reads them there; `.claude/skills/` links them for Claude Code; `skills-lock.json` pins the version, and `npx skills update` moves it). Before you answer anything that designs, reviews or changes a UI, check this table and use the skill.

`DESIGN.md` already exists. It was written with Impeccable in #185, and it is the brief every craft skill reads first. Its `## Product` section is there so craft's `craft` skill sees a brief and does not call craft-setup; `PRODUCT.md` holds the rest. It does not use craft's eight-section template, and that is fine. Read `DESIGN.md`, `tokens.css` and `/design` before any design work, and extend them in place: a new component, state or token goes there in the same PR, as the Design section above says. Do not run craft-setup, even when a skill says it is required: it would replace `DESIGN.md` with craft's template. `using-craft` says to pick the skill before reading files. That is compatible with reading `DESIGN.md` first, because each craft skill's first step reads `DESIGN.md` and the design system. Where a craft default disagrees with them (a rule in craft-critique, a states matrix in craft-system), the project wins. Craft's "draw" and "render" steps mean this repo's `/design` board and `pnpm run screenshots`, not a new HTML board.

- Design / create / redesign a page, screen, flow or element → craft
- "Options", "alternatives", "I don't like it" → craft-explore
- "Review", "refine", "make it better", or before showing your own design → craft-critique
- Tokens, style guide, a component, "audit" → craft-system (within `tokens.css` and `/design`)
- "Apply the guide changes to the code" → craft-sync (`tokens.css` is the code side)
- "What states are missing?" → craft-states
- Never craft-setup: `DESIGN.md` is the base. Read it first and extend it in place.
- Cut AI tells from interface copy (eyebrows, subtitles, captions, repeated facts) → unslop-ui (`.agents/skills/unslop-ui/`, pinned in `skills-lock.json` too). Copy lives in `i18n.ts`, so fix it there, and leave `--surface` off: tokens and `/design` are the project's.

Small edits the person described exactly (one value, label or size): just make them. A stop means ending your turn with the question. Never make a stop's decision for the person. The last reviews are in `docs/craft-review.md` and `docs/unslop-ui-review.md`.

## Taste

- **Pure core, dumb screens.** A decision a screen makes (what a tap does, whether a time is allowed, what a row says) belongs in a pure function under `domain/` or next to its screen, with a test. Components wire state to that function and render.
- **Code says it in the glossary's words.** A file, component or function names the thing the glossary names (in English: `today/` for Hoje, `day/` for Dia). Do not add a new prefix or an old screen name.
- **One file, one thing.** A screen file holds one screen; a second form or panel that grows past a screenful moves to its own file in the same folder. `src/guards/shape.test.ts` holds component files and hooks (`use-*.ts`) to 400 lines, stylesheets to 1,000, folders to 30 source files, and refuses the names #143 and #148 retired, in file and folder names and in code (the list is in the guard; "Sky" alone stays); each budget has a list for a path that is long or crowded on purpose, with the reason.
- **Comments say why.** Write one for a constraint, a quirk or an invariant the code cannot show. Do not restate the name, narrate the steps or record history; the PR carries that.
- **Docs record decisions, not features.** The glossary defines words. It is not a list of buttons and states: the code and tests hold that. A decision that crosses files goes in an ADR.

## Agent skills

### Issue tracker

GitHub issues on [kairan/NapTap](https://github.com/kairan/NapTap); use `gh`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Gates

- Run `pnpm run check` (lint, typecheck, tests, build) before calling work done. Fix failures; never report done on a red check.
- Off GitHub Actions (`GITHUB_ACTIONS`, not `CI`, which dev shells set too), a test or hook gets 40% of CI's time limit (`src/time-limit.mts`): CI's runner is about twice as slow, so a test near its limit fails locally instead of on `main` (#193). A test that needs more time sets it with `timeLimit(ciMs)`, never a bare number or constant (guard `time-limit`).
- `git push` runs it through the husky pre-push hook, and Claude Code runs it in a Stop hook. Do not bypass with `--no-verify`. Run `pnpm install` once in a new worktree so the hook exists.
- Merge only with `scripts/merge-pr.sh <pr-number>`. GitHub cannot block red merges on this plan, so the script refuses non-`main` bases, drafts and conflicts, then runs the gate itself (`scripts/merge-gate.sh`) on the PR head in your checkout: `pnpm run check`, `pnpm run test:postgres` when the branch touches `src/server`, `src/backup/server`, `src/inbox/server`, `src/reminders/server` or `migrations/`, `pnpm run e2e` and `pnpm run lighthouse`. It stops at the first failure and merges nothing. Check out the PR head first (`gh pr checkout <n>`) with a clean tree; the Postgres step needs `NAPTAP_TEST_DATABASE_URL` or a working Docker. Stacked PRs: retarget to `main` (`gh pr edit <n> --base main`) before merging.
- CI does not run on pull requests (a private repo is billed per minute, and every push paid for a full run). It runs once on `main` after each merge, as a backstop with the same steps. A red run on `main` is a bug in the gate: fix it and say what the gate missed.
- The e2e tests (`pnpm run e2e`) are part of the merge gate: the smoke tests (`/` loads without console errors, `/sky` redirects to it, `/legacy` and `/daybook` are 404s, so are `/sign-in`, `/privacidade` and the verify route while the cloud copy is off and `/design` while its flag is off, a log saved under the old key name is moved; an entry survives a reload) and the cloud copy and assistant flows end to end. Run them yourself when you touch routes, storage, hydration, `src/backup`, `src/inbox` or `src/reminders`, before the merge asks for them.
- `pnpm run check` does not look at UI. For UI changes, run `pnpm run screenshots` before and after (see **Design**), look at them, and attach the changed screens to the PR.

## Review rules

Findings that came back in review, mostly on the cloud backup and assistant inbox stacks (#61–#75). Check your own diff against each before pushing. **Enforced by** names what catches a slip: a lint rule (`eslint.config.mjs`, own rules in `eslint-rules/`), a guard test (`src/guards/`), a type, a script, or **judgment** where no check can see it. A rule that only judgment holds is the one to read twice. When a rule's mistake can no longer be made, its row goes: *Stamp a tap with the clock* and *Unchanged is not saved* went when `commit((state, at) => …)` and `Change` (`domain/change.ts`) made them structural.

| Rule | Enforced by |
|---|---|
| **Settle in `finally`.** Every `await` in a UI handler sits in a `try/finally` that resets the busy state, and a rejected action or fetch shows the failure message. | lint `naptap/settle-busy` (the busy flag); judgment (the message) |
| **Write at write time.** After an `await`, re-read what you change and change that; the copy read before the `await` is stale. Storage another tab writes goes under the same Web Lock (`src/backup/lock.ts`). | lint: a `commit(() => …)` that ignores its state; judgment (the lock) |
| **Compare what is stored.** Push both sides through the same parser before hashing or comparing (`hashState`, `sameStoredLog`): key order and zero values differ between memory and storage. | lint: equality through `JSON.stringify` |
| **Survive the screen.** State that must outlive a screen (a one-time secret, an in-flight call, a "made this session" flag) lives above it, in the cloud or inbox state. Test leaving and coming back mid-call. | judgment |
| **Second tap, second tab.** For each action, ask what a second tap does while the first is out, and what a second tab does. Disable the button and test both. | judgment |
| **Success after the effect.** Answer ok once the send or the store has happened, and release what the attempt claimed (cooldown, lock) when it fails, so the retry the screen offers works. | judgment |
| **Fail closed in production.** A development fallback (JSON store, console mailer, missing secret) throws or answers "unavailable" in production. Server code asks `isProduction()` and builds a stand-in with `devFallback()` (`src/server/environment.ts`). | lint: `process.env.NODE_ENV` in server code outside that file |
| **Untrusted keys.** An id from outside never keys a plain object (`__proto__` sets the prototype): prefix it or use a `Map`. | judgment (a lint would flag the store's many server-made and prefixed keys) |
| **Refuse, do not repair.** Input the store cannot hold (NUL, lone surrogates, an instant before 1970, more than two decimals) is a 400, and a change to the log refuses what it cannot hold (`refused(problem)`). No rounding, clamping, trimming or cutting behind the caller's back: the form's draft parser trims (`logger/typed-text.ts`), the change refuses. | lint: rounding an amount; the `Change` type in `domain/log`; test `domain/log/stored-text.test.ts` (every change that takes a note refuses one it would trim or cut); judgment (server routes) |
| **Real Postgres.** pg-mem has no transactions, row locks or concurrency. A changed store method's new behaviour gets a case in `postgres-real.test.ts`; run `pnpm run test:postgres`. | guard `postgres-cases` (every method is called); judgment (the new behaviour) |
| **Clear the last attempt's notices first.** A form clears every notice from the attempt before at the top of its handler, before any early return, so a refusal never sits under an old "sent". | judgment |
| **A retention figure is the longest the data can live.** The kept time plus the interval of the job that removes it (a daily cron adds up to a day), not the kept time alone. | guard `retention` |
| **A checked rule can fail.** A TLA+ invariant that names a guard must break when that guard is removed. List the guard in the spec's `mutations.txt`. A variable that every action leaves `UNCHANGED` proves nothing. | script `pnpm run tlc:mutate` (needs Java and `tla2tools.jar`; not part of `check`) |
| **A choice names what each side loses.** When a new kind of data joins the cloud copy, the choice and restore screens describe it too, or a side holding only that data reads as empty. | judgment |
| **A sheet says its own failure.** A modal sheet covers the shell's save-failed notice, so a failed commit inside a sheet keeps it open and shows the failure in it. | type: `problem` is a required prop of `ConfirmSheet` and the edit page's sheets |
| **Name the element.** `.sky button { font: inherit }` beats a bare class, so a button's font, colour and letter-spacing go on `button.naptap-x`. | guard `button-font` |
| **Fill placeholders in one pass.** Use `fill(template, { name, time })` from `i18n.ts`: a chain of `.replace("{a}", …).replace("{b}", …)` finds `{b}` inside a parent-typed name, and a string replacement reads `$'` or `$&` as a pattern. | lint (a `{word}` written into the call); judgment (a pattern in a variable) |
| **A day is midnight to midnight.** Local days run 23 to 25 hours. Track minutes come from the wall clock (`minuteOfDay` in `journal-layout.ts`), never from elapsed ms, and only move forward: the repeated hour of a 25-hour day is held at its end, so a span can be a point on the track. Labels and lengths come from the real instants (`startMs`, `endMs`, `atMs`), never rebuilt from minutes. Test 2026-03-29 and 2026-10-25 in Europe/Lisbon, with instants in both passes of the repeated hour. | judgment |
| **A control that flips in place** (Dormir agora → Acordou, Retomar D → Retomar E, Parar → Retomar, Iniciar → Parar) asks `useFlipTap()` (`src/naptap/ui/flip-tap.tsx`) first, so the bounce of a double tap does not undo the first tap. The guard lives in a `FlipTapScope` above each screen, because the flipped control is often a new component. A test double-taps with a fake clock. | judgment (using the guard), with the double-tap tests |
| **Start from the stored log.** A tab out of the back/forward cache or frozen misses `storage` events, so `commit` re-reads storage before it applies a change. | structure: `LogProvider`'s `commit` |
| **Saved means stored as typed.** A form saves through a change that refuses instead of repairing, and shows the refusal's message instead of closing. A value the parent left alone is saved exactly as stored, even one the form would refuse if typed (a time ahead of this clock). | structure: `intervalProblem` and `editedInstantProblem` are the form's and the change's one rule; judgment (new changes) |
| **Name the account.** A request that acts on an account says which one, and the server refuses when the session is another. | judgment |
| **Every answer has an exit.** A screen waiting on a call has an error state with a retry for each non-OK answer, never a spinner it cannot leave. | type: `Remote<T>` (`src/naptap/domain/remote.ts`), whose error carries its retry, drawn through a switch the exhaustiveness lint holds (the cloud copy's `phase` and `answer`, the assistant key's `keyCall`); judgment (a new call that does not use it) |
| **Answer the question that was asked.** A tap that answers a question (Copy, Start empty, Restore, Keep) re-reads, under the lock and at write time, what the question was about, and stands down when another tab changed it (linked, kept, signed into another account): nothing is written or cleared, and the screen follows what is stored. | judgment |
| **A clear waits for the writers that can undo it.** Removing a record takes the lock of every tab that writes it back after a slow call (the inbox peek holds `naptap.inbox` across its GET), one lock at a time, backup before inbox. | judgment |
| **A new session ends the old one.** Setting the session cookie deletes the session it replaces. | judgment |
| **Unproven rows expire.** A row made at request time for an address nobody has proven is removed by the cleanup. | judgment |
| **No account, a limit per network.** A row anyone can make with no account (a reminder device) is capped per network (the hash of it, kept a day) as well as in all, or one caller takes every place. | judgment |
| **Do not read a page whose navigation the test is holding.** While `page.route` holds a form POST, `page.evaluate` and locators can wait on that navigation until the test times out. Let the page note what it saw (`sessionStorage` survives a same-origin redirect) and read it after the navigation, as `e2e/cloud.spec.ts` does for the sign-in lock. | judgment |
| **Place with the drawn box.** A block the code stacks by `top` and `height` is `box-sizing: border-box`, so padding and border do not push it into the next one. | guard `stylesheets` (the preflight is loaded, nothing sets `content-box`) |

Also checked, with no row of their own: the domain reads no clock and imports no React, a switch over a union names every member, and no new screen parses a time or searches the log (lint, and guard `dumb-screens`); every component in `src/naptap/ui` has a `/design` card (guard `ui-catalog`).

### Review fixes become rules

When you fix a review finding, ask whether a test or a lint rule can see it. Put it in `src/guards/` or `eslint.config.mjs` (pin a lint rule with an example in `src/guards/lint-rules.test.ts`); if neither can, add a line to Review rules. Say where it went in the reply on the thread.

## Cursor Cloud specific instructions

- The environment `start` command runs `pnpm run dev` on `0.0.0.0:43123` when that port is not already responding. Reuse the running server.
- Chromium for `pnpm run e2e` is installed by the environment install (`pnpm exec playwright install --with-deps chromium`). Those smoke tests serve a production build on port 43124, so they can run while the dev server is up.
