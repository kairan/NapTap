---
status: accepted, as a bet on learning and growth; closed after step 2 on 6 November 2026
date: 2026-11-01
---

# Effect on the server only, starting with one route, and never in the browser

[Effect](https://effect.website) is a TypeScript library in which a function returns an `Effect<Success, Error, Requirements>` value instead of a Promise, so the compiler tracks which failures can happen and which services a piece of code needs. Version 4 (4.1.1 on npm at the time of writing, released as "one ecosystem, zero dependencies") ships typed errors, retries, timeouts, scoped resources, `Schema` for parsing, an HTTP layer, SQL clients and test layers in a single `effect` package. This ADR decides whether NapTap uses it, and where.

**Decision in one paragraph.** NapTap may use Effect in **server code only**: `src/server`, `src/backup/server`, `src/inbox/server` and the Route Handlers under `src/app/api` that call them. It is **never imported from code that runs in the browser** (the Daybook, the cloud copy client, the inbox client), and a guard enforces that. Adoption starts with **one trial route**, `PUT /api/backup`, which is moved to Effect behind the same HTTP contract and the same tests. A second route moves only after a follow-up decision that looks at the trial's diff, its tests and its cold start. The stores (`store.ts`, `postgres.ts`, `inbox-store.ts`) and their Postgres transactions are not rewritten in this step. If the trial is not judged worth it, it is reverted and this ADR is marked rejected.

## Context

### What the server code looks like today

- Each route is a plain `async` function that returns a `Response` (`putBackupRequest`, `getBackupRequest` in `src/backup/server/backup-api.ts`, and the inbox handlers in `src/inbox/server/inbox-api.ts`). A route is a long series of early returns, and each route has its own. `putBackupRequest`: flag off is 404, no session is 401, cross-origin is 403, no consent is 403, wrong content type is 415, too large is 413, unparseable is 400, wrong account is 401, then the store call and its own outcomes (`ok`, `noAccount`, a conflict that becomes 409). `getBackupRequest` checks only the flag, the session and the account header: browsers omit Origin on a same-origin GET, so the PUT's Origin check there would refuse every restore. A store or session call that throws (the JSON store in production, a lost database connection) is not an answer at all: it escapes the route and Next sends a 500.
- Input is checked by hand-written parsers (`parsePutBody`, the inbox item parser, `parseLog`). The review rules ask them to **refuse, not repair**: NUL, lone surrogates, an instant before 1970 or more than two decimals is a 400, never rounded or clamped.
- Development fallbacks **fail closed in production**, in two ways. The JSON file store throws in `src/server/index.ts` when `NODE_ENV=production`. The console mailer in `mailer.ts` prints the code (originally the magic link) and returns `true` in development; in production it sends nothing and returns `false`, and `requestSignInCode` (originally `requestSignInLink`) in `src/backup/actions.ts` turns that into the typed answer `{ error: "unavailable" }` and releases the sign-in claim, which the sign-in screen shows as such.
- About 1 800 lines of non-test server code, most of it in `postgres.ts` (643) and `store.ts` (393). Tests run against pg-mem, a JSON store and real Postgres (`npm run test:postgres`).

### What the review rules keep catching

Most of the rules in `AGENTS.md` under "Review rules" are about the client: locks, stale reads after an `await`, double taps, a second tab, a screen left mid-call. A smaller group is about the server, and it is the group that typed errors would help with:

- **Every answer has an exit**: each non-OK outcome has to reach the screen as something it can show and retry.
- **Fail closed in production**: a fallback must throw or answer "unavailable".
- **Refuse, do not repair**: input the store cannot hold is a 400.
- **Success after the effect**: answer ok only once the store has written, and release what the attempt claimed when it fails.
- **Name the account**: a request says which account it acts on, and the server refuses when the session is another.

Today these are kept by review and by tests that enumerate status codes. The store's own results are already a closed union (`PutResult` in `store.ts` includes `{ ok: false; noAccount: true }`), but the route returns `Promise<Response>`, so nothing in the types forces each outcome, or each early return, to have a status.

### Constraints

- **The browser bundle.** The Daybook is a client-heavy page that loads on bad connections, and every byte it ships is paid at 3am. The client code is also where the locking and tab rules live, and it is written and reviewed in plain `async` and `try/finally`.
- **Next.js 16 Route Handlers** export plain `GET`/`PUT` functions that take a `Request` and return a `Response` (see `node_modules/next/dist/docs/`). Whatever we use has to end in that shape at the edge of each route.
- **Real Postgres.** Store changes need a case in `postgres-real.test.ts`. A change of library in the store layer would touch transactions and row locks, which pg-mem cannot check.
- **One maintainer, and agents.** Code is written and reviewed by one person and by coding agents. A second programming style in the same repository costs review time on every PR that crosses it.

## Decision

### 1. Server only, enforced

- `effect` is added as a dependency and imported only from `src/server/**`, `src/backup/server/**`, `src/inbox/server/**` and `src/app/api/**`.
- A directory is not enough. Not every file under `server/` imports `server-only`: `tokens.ts`, `store.ts`, `postgres.ts`, `sql.ts`, `client-ip.ts`, `migrate.ts` and `src/inbox/server/inbox-store.ts` do not, and `src/backup/privacy-note.ts` imports `tokens.ts` for `/privacidade`. An `effect` import in `tokens.ts` would follow that import into any client module that reaches it.
- So the guard is a **list of files**, not of folders. A test in `src/guards/` fails `npm run check` when a file imports `effect` or `effect/*` and either (a) is not on the list, or (b) does not itself import `server-only`. During the trial the list holds one file, `src/backup/server/backup-api.ts`. `server-only` alone is not enough: it fails the build only when a client module reaches the file, and a Server Component does not count, so `src/app/privacidade/page.tsx` reaching `tokens.ts` through `privacy-note.ts`, or the verify route importing `hashToken`, would load the runtime with `server-only` in place. Adding a file to the list is a line in the guard that a reviewer sees, and the PR that adds it says which routes then load `effect`.
- The browser keeps plain `async`/`await`, `try/finally` and the Web Lock in `src/backup/lock.ts`. The review rules for the client do not change.

### 2. The trial: `PUT /api/backup`

The trial moves `putBackupRequest` to Effect and nothing else.

- **Its own module first.** `backup-api.ts` is not only the backup route: `src/app/api/auth/verify/route.ts` imports `sameOrigin` from it, and `inbox-api.ts` imports `json` and `sameOrigin`. An `effect` import there would put the runtime on the sign-in and inbox routes too, outside the figures section 3 reads. So a first commit, with no change in behaviour, moves `json` and `sameOrigin` to their own module (`src/server/http.ts`) and points both importers at it. After that only `src/app/api/backup/route.ts` imports `backup-api.ts`; section 3 checks the other routes did not change.

- **Same contract.** Status codes, bodies and headers are unchanged. The existing `backup-api.test.ts` cases must pass without edits; a test that has to change is a sign the contract moved.
- **Typed outcomes.** Each early return of `putBackupRequest` becomes a tagged error (`FlagOff`, `NoSession`, `CrossOrigin`, `ConsentRequired`, `UnsupportedMedia`, `TooLarge`, `BadRequest`, `WrongAccount`, `NoAccount`, `Conflict`). The list is that route's; a later route takes its tags from its own code and tests, not from this one (GET has no Origin, consent or content-type check). One function at the edge of the route maps every tag to its `Response`, and the compiler fails when a tag has no mapping. That is the point of the trial: "every answer has an exit" checked by `tsc`, not by review.
- **The store stays as it is.** The route calls the existing `getStore()` and `currentAccount()` through `Effect.promise`, which treats a throw or a rejection as a defect, not as an error in the typed channel. A store method is wrapped, not rewritten. Not `Effect.tryPromise`: in 4.1.1 its one-argument form puts every throw in the error channel as `Cause.UnknownError`, so the ten tags would no longer be the whole union, and mapping `UnknownError` to a `Response` to make it so would catch the production throw from `getStore()` and answer it instead of failing. The edge runs the program with `Effect.runPromise`, which rejects on a defect, so a store throw still escapes the route as a 500, as today. Two checks pin that, because a store throw can come from more than one call: `currentAccount()` calls `getStore()` as soon as a session cookie is present, before the route reaches its own `getStore()` at the consent check.
  - **One test per wrapped call.** `backup-api.test.ts` mocks `currentAccount` and `getStore`, so each call the route wraps (`currentAccount()`, `getStore().consentVersion()`, `getStore().putBackup()`) gets its own case: earlier calls succeed (the `currentAccount` mock returns an account), that call throws a given `Error`, and the route must reject with **that same error**. A rejection from anything else (such as `cookies()` outside a request) does not pass, and neither does a program that answers one of those throws with a `Response`.
  - **A lint rule for the shortcut.** `eslint.config.mjs` forbids `Effect.tryPromise` and any reference to `UnknownError` in the files on the guard's list, which is where the route's program lives (`src/app/api/backup/route.ts` only re-exports it). The selectors are **added to the existing `no-restricted-syntax` block** for `src/**/server/**` and `src/app/api/**`, not set in a new block: each block replaces the rule's selectors, so a new block would drop the `fetch` signal selector there. `src/guards/lint-rules.test.ts` pins both on `backup-api.ts`: the new selectors and the `fetch` one still firing. Mapping `UnknownError` to a `Response` is exactly what would let a call the tests forgot answer a production throw, so the rule makes that take a deliberate lint exception rather than a quiet line.
- **Parsing stays as it is.** `parsePutBody` and `parseLog` are called as they are. Replacing them with `Schema` is a separate question (closed as not pursued, see Open questions), because `parseLog` repairs on load by design and the inbox parsers refuse, and a schema library has to do both without blurring which is which.
- **Fail closed stays as it is.** The JSON store's production throw in `index.ts` and the mailer's `false` (answered as `unavailable`) are not moved into Effect layers during the trial.

### 3. How the trial is judged

The trial PR goes up with these figures, and the follow-up decision reads them:

- The diff of `backup-api.ts`, side by side with today's version.
- Whether any status a test enumerates went unmapped before the compiler caught it, or the compiler caught something the tests did not.
- Server bundle size and cold-start time on the host, before and after, for `/api/backup`, and for `/api/auth/verify` and `/api/inbox` to show they did not change (they should not load `effect` at all).
- `npm run check`, `npm run e2e` and `npm run test:postgres` green.

If the follow-up says yes, the next step is the inbox POST, which has the most outcomes (404 when the flag is off, 400, 401, 409, 413, 415, 429 with `Retry-After`). The tag union for any route is taken from its code and its tests (`inbox-api.test.ts`), not from this list. If it says no, the trial is reverted and `effect` is removed from `package.json`.

## Considered options

### A. Adopt Effect across the codebase, client included

One style everywhere, and the client's async work (upload scheduler, restore, inbox peek) would get typed errors, interruption and retries. **Rejected.** It adds the Effect runtime to the Daybook's bundle, rewrites code whose correctness rests on the Web Lock, `try/finally` and the review rules for stale reads and second tabs, and would need the TLA+ specs and those rules checked again against new code. The client's hard problems are about tabs and time, which Effect does not solve.

### B. Server only, all at once

Move every route and the stores in one stack. **Rejected for now.** The stores carry the Postgres transactions and row locks, which only `postgres-real.test.ts` can check, and the benefit of typed errors is mostly at the route edge. Doing it all at once also skips the question this ADR leaves open: whether the style pays for itself here at all.

### C. Use only `Schema` for input parsing

Keep plain `async` routes, and replace the hand-written parsers with `effect/Schema`. A smaller step with a clear payoff: declared shapes, decoding errors with a path. **Not chosen as the first step**, because the parsers are where "refuse, do not repair" is enforced character by character (NUL, lone surrogates, two decimals), and moving them is a riskier change than the route edge. It was left open then and is closed as not pursued (see Closing decision).

### D. A lighter typed-error library (`neverthrow`, a local `Result` type)

Gets "every outcome is handled" without a runtime or a new style. **Not chosen for the trial**, because it brings none of the rest (retries, timeouts, scoped resources, test layers), and the trial should answer whether the rest is useful. If the trial shows that only typed outcomes matter, a local `Result` type is the fallback and needs no dependency.

### E. Do nothing

The server is small, the tests enumerate every status, and the review rules work. **A real option**, and the trial's revert path leads back to it at the cost of one PR.

## Consequences

- **One dependency, one place.** `effect` is a single package with no dependencies of its own, used only on the server. The guard keeps it from spreading by accident.
- **Two styles on the server during the trial.** One route in Effect, the rest in plain `async`. That is the cost of trying before deciding, and it lasts until the follow-up.
- **Agents and reviewers need to read Effect.** The trial PR should be readable by someone who knows TypeScript and not Effect; if it is not, that is a finding for the follow-up.
- **Upgrades.** Effect's minor releases break APIs (4.1 changed crypto, child processes, persistence and SQL). The trial uses none of those, but a wider adoption would mean reading each release's breaking changes, as for Next.
- **No change for parents.** No route, status, body, storage key or UI changes. A parent who never signs in runs no server code at all.

## Trial results

The trial is `putBackupRequest` in `src/backup/server/backup-api.ts`, with `effect` 4.1.2. Figures are from `next build` on `main` and on the trial branch.

- **Contract.** `backup-api.test.ts` passes with no existing case edited; four cases were added, one per wrapped call (`currentAccount`, `consentVersion`, `request.text`, `putBackup`), each checking that the route rejects with the very error thrown.
- **Diff.** The function grows by about 50 lines: ten one-line error classes, an `answers` table of one line each, and the program, which reads like the old early returns with `yield* Effect.fail(new X())` in place of `return json(...)`. The `Effect.catch` at the edge needs one cast, from the mapped table to a function of the union.
- **The compiler.** Deleting one entry of `answers` fails `tsc` (`Property 'TooLarge' is missing`), so a new outcome with no status cannot ship. During the trial no status went unmapped before the compiler saw it, so the count of bugs it caught that tests had not is zero; what it adds is that the check no longer depends on a test listing the case.
- **Bundle and cold start.** Server JS under `.next/server` goes from 1 831 KB to 1 904 KB (+73 KB). Only the backup route references the chunk that holds `effect`; `/api/auth/verify` and `/api/inbox` do not. Loading each built route module in a fresh Node process takes the same time before and after (median of seven: backup 76.8 ms to 77.1 ms, verify 78.0 ms to 76.5 ms, inbox 77.2 ms to 74.8 ms). This measures module load on a laptop, not a serverless host, so the host question below stays open.
- **Cost.** `getBackupRequest` in the same file is still plain `async`, and the route file now holds two styles.

## Follow-up decision

2026-11-05: go for the rest of the routes, in the trial's pattern, and judge them against the trial's figures before anything else moves. The fail-closed check as a layer and the stores each wait on the result of the step before. Tests for the outcomes no test enumerated, and for each awaited call throwing, land first, against the plain `async` routes, so the conversion edits no test.

## Rollout results (step 1)

Step 1 moved the other routes to Effect: the inbox (POST, GET, ack), `GET /api/backup`, `GET /api/session`, the cleanup cron and sign-in verify (#158 to #161). Figures are from `next build` on `main` (f9363eb) and on each layer, measured the same way as the trial.

- **Contract.** Tests for the outcomes no test enumerated, and one case per awaited call that throws, landed first (#158) and passed against the plain routes. The conversions then edited and added no route test. One guard changed: `routes.test.ts` reads each `route.ts` for its outcome counts, and sign-in's counts moved out with its handler into `verify-api.ts`.
- **The compiler.** Deleting any entry of an `answers` table fails `tsc`, for all 32 tags in five files, and so does failing with a tag the union does not list. But adding a store outcome with no case also fails `tsc` on the plain route (TS2366, "Function lacks ending return statement"): each early return already wrote its status inline. What Effect adds at the route edge is a named tag per outcome and one table per file, not a check the plain code lacked.
- **Bugs found.** None.
- **Size of the code.** Non-test lines of the converted files go from 443 to 595 (+34%, including the shared edge `respond.ts`): inbox +43%, cleanup +38%, session +68%, sign-in +46%, backup +1%.
- **Two styles.** None by the rule's definition. `cleanup.ts` keeps one plain `async` helper and `verify-api.ts` keeps three, because those catches answer or count a throw, which must not happen inside Effect.
- **Server cost.** Each route that newly loads Effect loads about 72 KB more (inbox 386 to 458 KB), as at the trial. Turbopack writes one copy of the runtime chunk per route group, so total server JS on disk goes from 1 934 to 2 717 KB; no route loads more than one. Cold module load goes up 2 to 3 ms (about 3%) on those routes, inside the 5 ms budget.
- **Tests.** No setup or mock changed for the conversions.

**Verdict.** On these figures alone, step 1 is no clear difference: the compiler already forced an answer per outcome, the code is a third longer, nothing was found, and each route pays 72 KB and a few milliseconds. Effect is kept anyway, as a deliberate bet: the maintainer wants to learn it on real code, and the server is expected to grow, which is where services, Layers, scoped transactions and retries would pay for themselves. The routes add little more, so the bet is spent on step 2 (the production check as a Layer, test Layers in place of `vi.mock`) and then the stores. It is checked again after step 2, against figures that can fail: fewer mocks in the tests it touches, and added code that reads better than plain `async` would have. If it does not pay there, the revert path above still applies.

## Rollout results (step 2)

Step 2 gave the route programs the store and the session as services (`Store`, `Session` in `src/server/services.ts`) instead of calling `getStore()` and `currentAccount()`. `ServerLive` builds them from `getStore()`, so the routes, the alerts and the server actions still share one store and one connection pool. Each route module now exports a factory over its services (`backupRoutes`, `inboxRoutes`, `sessionRoute`, `verifyRoute`, `cleanupRoute`; `verifyRoute` and `verify-api.ts` were later removed on 12 December 2026 when sign-in moved to an in-app 6-digit code Server Action in `src/backup/actions.ts`). `route.ts` passes the production layer, and the tests pass a store in memory (`servicesOver`). `getStore()` stays plain for the alerts, `session.ts` and the server actions (option A of the step's decision). Figures are from `next build` on `main` (42792f6) and on the step's branch, measured the same way as step 1.

- **Mocks.** The five route test files go from 9 `vi.mock` calls to 0: backup 2, inbox 2, session 2, sign-in 2, cleanup 1. Each builds its handlers on a test layer instead. The sign-in test now runs the real `createSession` and checks that the cookie opens the account, where it matched a fake value before. The other files that mock the store are unchanged: the actions (3 and 2), the alerts (1 and 1) and `session.test.ts` (2).
- **Fail closed.** In production without `DATABASE_URL`, building `ServerLive` throws. The build is a defect, so a route rejects (Next answers 500) and never answers (`services.test.ts`). A server action rejects as before.
- **The flag moved to the edge.** A layer is built before the program's first line, so a store layer would have turned every route of a feature that is off into a 500 on a host without a database. `respond()` now answers the flag's 404 before it builds anything, and the `FlagOff` tags leave the five unions. `routes.test.ts` runs its flags-off check as production with no `DATABASE_URL`; removing the edge's check fails 12 tests.
- **Contract.** It is unchanged on a configured host. On a production host with a feature on and no database, the answers that used to come before the store now end in a 500: the cron's 401 without a bearer, the inbox POST's 401 without a key, and sign-in's 403 from another site. Each still fails closed.
- **The compiler.** A program that asks for a service its route is not given fails `tsc` (giving cleanup the session: TS2345). Plain `getStore()` had no such check. The same injection written as plain function parameters would get the same check.
- **Bugs found.** None in the existing code. The hazard above was the step's own, and it was caught before any code.
- **Spread.** Files that import `effect` go from 6 to 7 (`services.ts`). Routes that load it stay 6 of 6, and no page loads it. `record.ts` and `report.ts` take an optional store and stay plain; the actions are unchanged. No file mixes the two styles.
- **Size of the code.** Non-test lines of the touched files go from 769 to 809 (+5%, inside the 30% budget). The route test files grow by 2 to 5 lines each.
- **Server cost.** Each route loads 11 to 12 KB more (backup 457 to 469 KB), and the cron 58 KB more (410 to 468 KB): `services.ts` brings in the session code, which the cron never needed. Total server JS on disk goes from 2 717 to 3 103 KB. Cold load moves by 0 to 1 ms, inside the spread between runs.

**Verdict.** No clear difference. The figure the bet named does move: the route tests drop every mock, and fail closed is now tested at the layer and at the edge. But that gain comes from passing the store in rather than reaching for it, and plain `async` code with the store as a parameter would get the same tests and the same compiler check, without the extra kilobytes or the factories. What Effect adds on top is the requirement type on each program, which this server is too small to need yet. Whether the bet continues is the maintainer's call; the revert path above still applies.

## Closing decision (6 November 2026)

The rollout stops at step 2. The check the bet named came back as "no clear difference" twice (step 1, step 2): the one figure that moved, the mocks, would move the same with plain `async` and the store passed in. What stays:

- **The routes stay as built** (Effect, with the `Store` and `Session` services and the `answers` tables). Reverting costs more than keeping them, and the bet was to learn Effect on real code. The revert path above still applies, and is the maintainer's call if the code ever reads worse than the plain version would.
- **The stores and the parsers stay plain.** `postgres.ts` is not moved to Effect's SQL client, and `parseLog` and the inbox parsers are not replaced by `Schema`. Neither has a figure that could pass, and both carry rules (refuse, do not repair; real Postgres locks) that a rewrite would put at risk for no gain a test can show.
- **New server code is plain `async` unless it is a route**, where it follows the pattern in `respond.ts` and `services.ts`. A reason to widen this (retries, scoped transactions, a larger server) is a new ADR, with figures that can fail.

The open questions below are closed with it; each says how.

## Open questions

All closed on 6 November 2026 by the decision above.

- **`Schema` for the parsers.** *Not pursued.* Whether `effect/Schema` can express "refuse, do not repair" (NUL, lone surrogates, an instant before 1970, more than two decimals) as strictly as the hand-written parsers, and whether `parseLog`'s repair-on-load belongs in a schema at all.
- **The stores.** *Not pursued.* Whether `postgres.ts` would gain from Effect's SQL client and scoped transactions, and how that would be checked against real Postgres.
- **Fail closed as layers.** Answered by step 2 (above): the JSON store's production check is now a layer that cannot be built. The mailer is not a candidate: it is a per-send answer, not a startup check, and there is nothing to gain. `sign-in-form.tsx` / `use-sign-in.ts` shows `{ error: "unavailable" }` and a rejected `requestSignInCode` (originally `requestSignInLink`) with the same `cloud.sendFailed` notice, and the `finally` in `requestSignInCode` releases the claim either way, so a throwing layer would change neither what the parent sees nor the retry. It would only swap the `unavailable` answer that `actions.test.ts` pins for a rejection.
- **Host cold start.** *Not measured on the host.* Whether the runtime's import cost matters on the chosen serverless host; the trial measures it. The figures are module load on a laptop, 0 to 3 ms on the routes that load it. If a slow first request shows up in production, measure it there before anything else.
