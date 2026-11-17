# Architecture review: loggers, the log and Dia

Analysis only, from 17 November 2026 at `24df70e`. Nothing in the code changed. The review applies the
pstack skills installed in this PR (`.claude/settings.json`, `pstack@cursor-plugins`):

- **`/architect`** over the loggers (`src/naptap/logger`), the log they write (`src/naptap/domain/log`,
  `quick-log.ts`, `now-state.ts`) and Dia (`src/naptap/day`, `domain/journal-layout.ts`, `domain/view.ts`).
  This code was the Daybook before #143 (`src/daybook`). The lenses are *Model the Domain*, *Type System
  Discipline* and *Boundary Discipline*.
- **`/correct`** over the repo. It looks for the notes in `AGENTS.md`, `DESIGN.md` and the other docs
  that could become a type, a lint rule, a test or a script (*Encode Lessons in Structure*), and for
  anti-patterns worth banning.

The findings are ranked by impact: a live bug first, then what removes a whole class of mistakes,
then tidying. Line numbers are at `24df70e`.

**Status at `34c3559`:** the order of work is finished. Every step landed in #189–#192 and #195–#198, except
`TimerPhase` (step 8) and the R15 lint, which were dropped on purpose. Each step and each rule
below says which PR took it and what was dropped.

## What already works

The core is in good shape, and the findings below build on it.

- **Pure core, dumb screens holds.** Outside `/design`, only three `.tsx` files call `Date.parse`, and
  four look through `store.entries`. Decisions live in `domain/` and in the pure helpers beside each
  screen (`breast-times.ts`, `time-rules.ts`, `instant-draft.ts`).
- **The changes are pure functions.** `commit(recipe)` re-reads storage, and the stored log is parsed on
  load (`storage/storage.ts:81`).
- **Many lessons are already machine-checked.** `src/guards/` and `eslint.config.mjs` cover tokens,
  button fonts, copy, shape, `fill()`, `settle-busy`, rounding amounts and `commit(() => …)` in backup
  and inbox.

## Ranked summary

| # | Finding | Kind | Impact | Size | Status |
|---|---|---|---|---|---|
| 1 | Logger taps and saves are stamped with the tick, not the clock | live rule violation | high | S | fixed in #189 |
| 2 | A change cannot say "refused": `next === state` decides | type | high | M | fixed in #191 |
| 3 | `BreastEntry` has three different rules for what is valid | boundary | high | M | fixed in #190 |
| 4 | Forms and the log check the same input twice, and the log repairs it | boundary | high | M | fixed in #191, #195, #196 |
| 5 | A timer's phase is spread over nullable fields; open-entry lookups disagree | state machine | medium-high | M | fixed in #190 and #192 (`FeedPhase`; `TimerPhase` dropped) |
| 6 | "Instant or span" is re-derived in 8+ places, with no exhaustiveness | union / registry | medium | S | fixed in #190 |
| 7 | Logger navigation and confirms are parallel booleans | union | medium | S | fixed in #192 |
| 8 | Feed side buttons flip in place without the tap guard | live rule violation | medium | S | fixed in #189 |
| 9 | Re-spelled unions and grab-bag input types | type tidy | low | S | fixed in #192 |
| 10 | Rules from `AGENTS.md`/`DESIGN.md` that can be encoded (part 2) | structure | high, cumulative | S each | done in #189–#192 and #195–#198 (R15 dropped) |

The order of work is at the end. The kinds ("live rule violation" and the rest) describe the code at
`24df70e`; the **Status** column says which PR fixed each one.

---

## Part 1: `/architect`

Each finding below describes the code at `24df70e`, before the fixes, so some files and lines it
names are gone (for example `today/use-timer-tap-guard.ts`, now `ui/flip-tap.tsx`). The ranked
summary says which PR fixed each one.

### 1. Logger taps and saves are stamped with the tick, not the clock

The review rule *Stamp a tap with the clock, not the tick* says that a tap which writes a time uses
`readNow()`. Several logger pages break it. They build `nowDate = new Date(now)` from `useLog()`'s
`now`, which can be up to a second old, and pass it into the commit. There are 11 call sites, in two
groups:

- **Taps that write the tick as the time (6).** `logger/sleep-form.tsx:92` (Parar) and `:97`
  (Retomar); `logger/breast-form.tsx:114` (Terminar), `:129` and `:130` (the side buttons);
  `logger/custom-timer-form.tsx:98` (Parar).
- **Saves that check against the tick (5).** The save on `logger/sleep-form.tsx:56-67`,
  `logger/breast-form.tsx:79-86` (the `saveTimed` branch) and `logger/custom-timer-form.tsx:64-69`,
  and both paths of `logger/instant-form.tsx:85-89` and `logger/custom-instant-form.tsx:53-62`. The
  log uses this `now` as the "not in the future" limit, so it can refuse or repair a time typed less
  than a second ago. That is the case `breast-form.tsx:72-73` already guards against for its rewrite
  branch.

`shell.tsx:102`, the rewrite branch of `breast-form.tsx:73` and the three forms that log a timer
after the fact (`new-sleep-form.tsx`, `new-breast-form.tsx`, `new-custom-timer-form.tsx`) do it
right. So the rule is known and still missed, which makes it a structural problem.

**Shape A (recommended): `commit` hands the recipe the instant.** Change `commit(recipe)` in
`storage/store.tsx:45` to `commit((state, at) => …)`. `at` is `readNow()`, taken inside `commit`. The
domain mutators already take `now: Date` as an argument, so call sites become
`commit((state, at) => stopSleep(state, entry.id, at))`. A screen no longer has a `Date` it could
pass by mistake. The tick `now` stays for display only.

**Shape B: brand the write instant.** Add `type WriteInstant = Date & { __brand: "WriteInstant" }`,
made only by `readNow()`, and have every mutator take it. The compiler then catches the mistake, but
every test and caller has to mint the brand, and `readNow` is still the caller's job.

A removes the choice. B only checks it. Pick A, and add a lint rule for what is left (part 2, R1).

### 2. A change cannot say "refused": `next === state` decides

A domain change returns `LogState`. It returns the same object both when there is nothing to do and
when it refuses (`sleep.ts:21`, `:41`, `:42`; `instant.ts:33`, `:52`; `custom.ts:50`, `:76`;
`breast.ts:281`, `:306`). The callers then tell the cases apart by identity:

- `storage/commit.ts:31`: `if (next === state)`, so `saved: false`.
- `inbox/pull.ts:231`: `if (next !== state)`, then it calls `decideProposed` a second time to learn
  *why*.
- The forms receive `false` for a refusal, for a no-op and for a failed `localStorage` write alike.
  `useFormProblem.stored` (`logger/use-form-problem.ts:21`) turns all three into "save failed, try
  again". That message is only true for the last one.

The review rule *Unchanged is not saved* exists because of this. Every form has to pre-check with a
second function, so that a refusal never reaches `commit` (finding 4).

**Shape A (recommended): a change returns a decision.**

```ts
type Change<P extends string = MessageKey> =
  | { kind: "changed"; state: LogState }
  | { kind: "unchanged" }
  | { kind: "refused"; problem: P };
```

`commitState` switches on `kind`. `commit` returns `{ ok: true } | { ok: false; why: "refused";
problem } | { ok: false; why: "storage" }`, so a form shows the refusal's own message and the inbox
reads `problem` instead of deciding twice. With the identity check gone, the review rule can go too.

**Shape B: keep `LogState`, make the checks mandatory.** Pair each mutator with an exported `check*`
function and add a lint rule that a `commit` recipe calling `stopSleep` must sit after
`checkStopSleep`. That is two functions that must agree for each change, which is the duplication
finding 4 is about.

Pick A. It is mechanical (`return state` becomes `return refused("…")` or `unchanged`) and touches
about 25 functions.

### 3. `BreastEntry` has three different rules for what is valid

There are three rule sets for one type:

| Rule | Storage (`storage/storage.ts:179-204`) | Inbox (`inbox/parse.ts:142-186`) | What the app writes (`domain/log/breast.ts`) |
|---|---|---|---|
| Runs are in order and inside the session | not checked | refused | yes |
| Only the last run may be open | "at most one open" | refused | yes |
| An open session has an open last run | not checked | **refused** | **no**: `pauseBreast` (`:136`) leaves a session open with every run closed (a paused feed) |
| `endedAt` equals the last run's end | not checked | **refused** | **no**: `breastSessionEnd` (`:59-72`) and `planBreast` (`:247`) add a trailing pause |

So the inbox refuses shapes the phone writes itself, and storage accepts shapes neither of them
writes. The same split exists for sleeps (`pausedMs` is refused by the inbox in `noPause`, at
`inbox/parse.ts:91`, but kept by storage) and for custom timers. Nothing says which set is the truth.

**Shape A (recommended): one invariant per kind, in the domain.** Write
`domain/entry-rules.ts` with `entryProblem(entry: LogEntry): string | null`, which holds the
invariants of a stored entry (start ≤ end, runs in order and inside the session, at most one open run,
an open run only in an open session, `pausedMs ≤ span`). Then:

- `parseLog` checks the shape and then calls `entryProblem`. It drops what fails, as it does now.
- `parseProposedEntry` calls the same function, then adds only what is the inbox's own policy (the
  clock skew, no pause on a proposal).
- A property test feeds every `domain/log` mutator random taps and asserts that `entryProblem` is
  null on every result. That is how "the inbox refuses what the app writes" would have been caught.

**Shape B: brand a valid entry.** Add `type StoredEntry<K> = Extract<LogEntry, { kind: K }> &
{ __valid: true }`, made only by the parser and by the mutators. It is stronger, but every test fixture
then needs the parser, for little extra once Shape A's property test exists.

Pick A. It also settles which rule is right for a paused feed and a trailing pause: write the answer
down once, in `entry-rules.ts`, with a test.

### 4. Forms and the log check the same input twice, and the log repairs it

*Boundary Discipline*: parse at the boundary into a type that is already valid, and trust that type
inside. Here, the boundary (the form) and the core (the mutator) each check, in different ways, and
the core repairs what it would otherwise refuse:

- Times: the form checks with `intervalProblem` (`logger/time-rules.ts:9-21`). The log repairs with
  `nextIntervalTimes` (`domain/log/shared.ts:64-91`), which quietly keeps the stored start or end when
  the typed one is bad. Those are two rules that must agree, and only one of them refuses.
- Instants: `instantAt` (`shared.ts:28-32`) moves a future time to now inside `createInstant`
  (`instant.ts:42`, `:60`, `:75`) and `createCustomEntry` (`custom.ts:61`). The form has its own
  `instantTime` (`time-rules.ts:38-49`). This repairs where the rule says *Refuse, do not repair*.
- Pause: `saveSleepTimes` clamps it (`sleep.ts:97`), and the form clamps it again
  (`sleep-form.tsx:46`).
- Fields: `instantFieldsProblem` and `instantDraft` (`logger/instant-draft.ts:19-56`) are a pair that
  must agree. `instantDraft` returns `null` "for fields that did not pass". The domain then checks the
  name and the amount a third time (`instant.ts:33-34`, `:92`), and `measureFits` re-checks custom
  amounts (`custom.ts:15-18`).
- The domain draft type carries the form's incompleteness: `InstantDraft`'s diaper has
  `condition?: DiaperCondition` (`instant.ts:16`). The log then refuses a draft with no condition
  (`instant.ts:52`).

**Shape A (recommended): parse drafts once; the core takes only valid drafts.** For each form, write
`parseXDraft(fields, stored, now): { ok: true; draft: XDraft } | { ok: false; problem: MessageKey }`
next to the form. It is the only place that turns typed text into a draft, and it refuses instead of
repairing. `XDraft` has every field required and already trimmed. Then:

- The mutators take `XDraft`, return `Change` (finding 2), and stop calling `trimName`,
  `isStorableAmount`, `instantAt` and `nextIntervalTimes`. The only refusals left in the core are
  about the *log* (an open sleep already exists, the type was removed), not about the input.
- The inbox has its own boundary (`parseProposedEntry`), and finding 3 already makes it share the
  stored-entry invariants.
- *Saved means stored as typed* now holds by construction: nothing between the parse and the store
  can change a value.

**Shape B: a validating core and thin forms.** Delete the form-side checks, have the mutators return
`Change` with a `problem`, and let forms show it. That is less code, but a form then cannot say "the
end is before the start" while the parent types (`breast-form.tsx:101` does that live), and the core
starts knowing about `datetime-local` text.

Pick A. Keep it local: `breast-times.ts` (`planBreastEditSave`) is already close to this shape, and is
the model for the others.

### 5. A timer's phase is spread over nullable fields; open-entry lookups disagree

A sleep, a feed and a custom timer each have phases (running, paused for a feed, ended, and back to
running on Retomar). These are encoded as `endedAt: string | null` on the entry plus, for a feed,
`endedAt` on each run (`types.ts:160-185`, `:234-243`). Each reader rebuilds the phase in its own way:

- `breast-form.tsx:110`: "paused" is `!running && entry.endedAt === null`. At `:117` it is
  `entry.endedAt === null || !openBreast(store)`.
- `breast-times.ts:23-24`, `:65-66`: `running = side !== null`, `finished = endedAt !== null`. That is
  two booleans for three phases.
- `now-state.ts:18-27`: the `feeding` state carries `paused: boolean` and `side: Side | null`. Those
  can disagree (`paused: false, side: null` is representable).
- `now-state.ts:25`: a sleep under a feed is found again by its *start time* (`sleepingSince`, matched
  as a string at `day/live-sessions.ts:40-45`), not by its id.

"The open entry" is looked up by five near-copies with different rules:

| Lookup | Where | Is a future start counted? |
|---|---|---|
| `latestOpen` (sleep, feed) | `domain/log/shared.ts:95-110` | yes |
| `openBreastEntry`, `openSleepEntry` | `domain/now-state.ts:47-83` | no |
| `runningTimer` | `domain/log/custom.ts:30-37` | yes, and it takes the *first* match, not the latest |
| inline copies of the same predicate | `custom.ts:106-112`, `:155-161`; `quick-log.ts:113-119` | yes |

The comment at `shared.ts:93-94` says that `latestOpen` picks "the one the now card shows". It does
not, once an open entry starts in the future, and the assistant inbox allows up to five minutes ahead
(`CLOCK_SKEW_MS`, `inbox/limits.ts:20`). **Plausible bug:** an assistant proposes a sleep that starts
two minutes ahead, and it lands. Hoje still reads "awake", because `nowState` skips it. A tap on
Dormir agora does nothing, because `startSleep` sees `openSleep` and refuses. Acordou is not offered.
This clears on its own after two minutes.

**Shape A (recommended): derive the phase, keep the stored shape.**

```ts
type FeedPhase =
  | { phase: "running"; side: Side; since: Instant }
  | { phase: "paused"; since: Instant }
  | { phase: "ended"; endedAt: Instant };
type TimerPhase = { phase: "running"; since: Instant } | { phase: "ended"; endedAt: Instant };

function feedPhase(entry: BreastEntry): FeedPhase;
function timerPhase(entry: SleepEntry | TimerCustomEntry): TimerPhase;
function openEntry(entries, key: "sleep" | "breast" | { typeId: string }, now): OpenEntry | null;
```

There is one `openEntry` with one future-start rule, and every caller above uses it. `NowState.feeding`
holds a `FeedPhase` and an optional `sleepId` instead of `side`, `paused` and `sleepingSince`. Screens
switch on `phase`. Storage, the cloud copy and the inbox format stay the same, so nothing has to be
migrated.

**Shape B: put the phase in storage.** For example `BreastEntry = { status: "running"; runs: […closed,
open] } | { status: "paused"; … } | { status: "ended"; endedAt; … }`. The type then forbids an open run
in an ended feed outright. But that needs a `v2` log, a migration in `parseLog`, a matching change to
the cloud copy snapshot and to the inbox contract (ADR 0002), and that is too much for three phases
that a derived function covers.

Pick A. Turn to B only if a fourth phase appears (for example a sleep paused without being stopped).
The TLA+ model in `docs/statecharts` describes the sleep's states, so tie `timerPhase` to it by name.

### 6. "Instant or span" is re-derived in 8+ places, with no exhaustiveness

The predicate `kind === "sleep" || kind === "breast" || (kind === "custom" && mode === "timer")` is
copied at `domain/view.ts:97-100`, `:108-110`, `:118-119`, `:536-538`; `domain/journal-layout.ts:134-136`;
`domain/event-title.ts:20-22`; `today/labels.ts:52-54`; and `inbox/apply.ts:52-54`. The start and end
helpers are copied too: `view.ts:96` `entryStart`, `view.ts:106` and `journal-layout.ts:132`
`entryEndMs`, `journal-layout.ts:488` `entryStartMs`, and `quick-log.ts:78`.

Nothing checks exhaustiveness. There is no `assertNever` in `src/`. `quickLog` ends in
`default: return result(state)` (`quick-log.ts:177-178`), which turns a new `QuickAction` into a
no-op instead of a compile error. The if-chains over `entry.kind` in `event-title.ts:34-48` and
`today/labels.ts:70-90` fall through to a default branch the same way.

**Shape A (recommended): one span view plus `assertNever`.**

```ts
type EntrySpan =
  | { shape: "instant"; atMs: number }
  | { shape: "span"; startMs: number; endMs: number | null };
function entrySpan(entry: LogEntry): EntrySpan; // a switch on kind and mode that ends in assertNever
```

Every helper above becomes a line over `entrySpan`. Add `assertNever` to `domain/` and end each
`switch (x.kind)` with it, replacing the `default:` in `quickLog`.

**Shape B: a registry per kind.** For example `const ENTRY_KINDS = { sleep: { span, deleteWhat,
title, … }, … } satisfies Record<LogEntry["kind"], KindSpec>`. A new kind then fails to compile until
every row is filled. That pays off when kinds are added, and none is planned (PRODUCT.md).

Pick A now. Reconsider B the next time a kind joins `LogEntry`, because `event-title.ts` and
`today/labels.ts` are the if-chains that would grow.

### 7. Logger navigation and confirms are parallel booleans

- `LoggerTarget` (`logger/logger-target.ts:3-6`) is `{ kind; editId: string | null }`. For an edit,
  `kind` is ignored (`shell.tsx:160` renders `EditEntryScreen` from `editId` alone). So
  `{ kind: "sleep", editId: <a feed's id> }` is representable, and `loggerKey` (`shell.tsx:42-45`)
  keys on both.
- The sheet's open state is two values that must agree: `logger` and `closing` (`shell.tsx:62`, `:66`).
  `closing` only means anything while `logger` is set.
- `EditFrame` holds `confirmDiscard` and `confirmDelete` (`logger/edit-frame.tsx:70-71`) beside the
  `confirmRemoveOther` prop. Three questions can be open at once in the type, and `closeLogger`
  (`logger/logger-close.ts:6-22`) needs an ordered list to pick one.

**Shape A (recommended): unions.**

```ts
type LoggerRoute =
  | { mode: "new"; what: ActivityKind | { custom: string } }
  | { mode: "edit"; entryId: string }
  | { mode: "new-type" };
type Sheet = { phase: "closed" } | { phase: "open" | "closing"; route: LoggerRoute };
type Confirm = null | "discard" | "delete" | "other";
```

`closeLogger` becomes a switch on `Confirm`.

**Shape B: a reducer for the whole shell** (tab, day, view, sheet, baby sheet). That also covers the
coupling between `tab` and `selectedDay` (`shell.tsx:94-97`), but it moves 300 lines that work today.

Pick A. Keep B in mind if the shell grows another sheet.

### 8. Feed side buttons flip in place without the tap guard

The review rule *A control that flips in place … ignores a different tap on the same circle within the
tap window* is met on Hoje only: `today/use-timer-tap-guard.ts` is used by `today/use-quick-panels.ts:42`
alone. On the feed's edit page, the side buttons flip in place: the running side's button becomes
"stop", the other becomes "start" (`logger/breast-form.tsx:119-136`). So a double tap can switch side
and then stop. **Fix:** move the guard to `ui/` with a key that is not tied to `QuickAction`, use it on
every `LogButton` whose glyph depends on `running`, and add the double-tap test the rule asks for.

### 9. Re-spelled unions and grab-bag input types

- Unions are re-spelled instead of imported: `quick-log.ts:10` (`"left" | "right"`), `:15`
  (`"wet" | "dirty" | "both"`), `now-state.ts:22`. Storage lists them a third time in
  `isSide`, `isDoseUnit` and `isDiaperCondition` (`storage/storage.ts:327-337`). Derive these from
  `as const` arrays, as `EVENT_ICONS` already is (`types.ts:12-54`).
- `JournalSleepLabel = "soneca" | "noite"` (`journal-layout.ts:6`, mapped at `:128-130`) is a second,
  Portuguese spelling of `SleepKind`. Use `SleepKind`. The label belongs to `t()`.
- `TimedInput` (`domain/log/shared.ts:4-11`) serves sleep and feed alike, so `sleepKind` is accepted
  for a feed, and `pauseMs` and `endedAt` mean different things per kind. Split it per kind (this
  comes for free with finding 4's drafts).
- `InstantFields` (`logger/instant-draft.ts:10-17`) holds every field of every instant kind at once.
  Make it a union per kind, so a diaper form has no `name`.
- `event-types.ts:85` decides "nothing changed" by comparing `JSON.stringify` output, which depends on
  key order (the rule *Compare what is stored*). Compare the fields, or use `Change` (finding 2).

---

## Part 2: `/correct`: rules that can be encoded

Assume each contributor is an agent that opens few files and copies the nearest example. A rule that
only lives in `AGENTS.md` fails silently. For each rule, the table gives the highest level that works
(architecture, then types, then a lint, then a test, then a script, and docs last). It also gives the
evidence that the mistake happens, and how to prove the check works.

### Rules to encode now

| # | Rule (source) | Status | Proposed level and check | Proof it fails on a real mistake |
|---|---|---|---|---|
| R1 | *Stamp a tap with the clock* (AGENTS.md, Review rules) | **Done** (#189). `commit((state, at) => …)` hands the recipe the clock, and a lint refuses `now`, `nowDate`, `nowMs` or `readNow` inside a `commit(`. The rule left `AGENTS.md` | **Architecture**: `commit((state, at) => …)` (finding 1). Then a **lint** in `src/naptap/**/*.tsx`: no identifier `now` or `nowDate` inside a `commit(` argument; the message names `commit((state, at) => …)` | `sleep-form.tsx:92`, `breast-form.tsx:114`, `instant-form.tsx:89` |
| R2 | *Unchanged is not saved* (AGENTS.md) | **Done** (#191). Every change returns a `Change` (`domain/change.ts`): changed, unchanged or refused. The rule left `AGENTS.md` | **Type**: `Change` (finding 2). Until then, a **lint** banning `===`/`!==` between `next` and `state` or `current`, with a message pointing at `Change` | `storage/commit.ts:31`, `inbox/pull.ts:231` |
| R3 | *Write at write time*: `commit(() => …)` throws away what was just read | **Done** (#189). The `commit(() => …)` lint covers `src/naptap` too | **Lint**: extend the same selector to `src/naptap/**`. Mark the one deliberate replace with a disable comment and its reason | `account/account-screen.tsx:25` (loading the sample replaces the log on purpose, so it needs the exception) |
| R4 | *Compare what is stored* (AGENTS.md) | **Done** (#189). A lint refuses equality through `JSON.stringify` and names `hashState` and `sameStoredLog` | **Lint**: ban a `BinaryExpression` whose two sides are both `JSON.stringify(…)`, outside `hashState`. The message names `hashState` and `parseLog` | `storage/commit.ts:75`, `domain/log/event-types.ts:85`, `backup/upload.ts:133` |
| R5 | *Refuse, do not repair* and *Saved means stored as typed* | **Done** (#191, #195, #196). The forms parse their drafts, and a change refuses what it would have to repair (step 7) | **Architecture**: drafts are parsed at the form (finding 4), and the core loses `instantAt` and `nextIntervalTimes`. **Test**: a property test that whatever a draft parser accepts is stored field for field | `instant.ts:42` moves a future time to now; `shared.ts:84-90` keeps the old start |
| R6 | One entry invariant (new, finding 3) | **Done** (#190). `entryProblem` (`domain/entry-rules.ts`) is the one rule for storage and the inbox, with a property test in `entry-rules.test.ts` | **Test**: `entryProblem` is null after every random sequence of `domain/log` mutators, and `parseProposedEntry(serialize(e))` accepts every entry the app wrote | a paused feed from `pauseBreast`, refused by `inbox/parse.ts:173` |
| R7 | *A control that flips in place* (AGENTS.md) | **Done** (#189). `FlipTapScope` and `useFlipTap` (`ui/flip-tap.tsx`) guard every flip-in-place button | **Architecture**: one guard in `ui/` (finding 8). **Test**: double-tap each flipping button with a fake clock | `breast-form.tsx:119-136` |
| R8 | Exhaustive switches over `kind` and `type` (new, finding 6) | **Done** (#189). `switch-exhaustiveness-check` over `src/naptap`. No `assertNever`: the lint already refuses a missing case or a `default:` | **Lint**: `@typescript-eslint/switch-exhaustiveness-check` with `requireDefaultForNonUnion: false`, plus `assertNever` in `domain/` | `quick-log.ts:177` (`default:` hides a new action) |
| R9 | *Pure core*: the domain takes `now`, never reads the clock (AGENTS.md, Taste) | **Done** (#189). A lint in `src/naptap/domain` refuses the clock and React | **Lint** in `src/naptap/domain/**`: ban `Date.now()`, a bare `new Date()` and `import … from "react"`. Exceptions with reasons: `newId` (`shared.ts:17`), `sampleStateForNow` (`sample.ts:205`) | none at present; this is a ratchet so it stays that way |
| R10 | *Dumb screens* (AGENTS.md, Taste) | **Done** (#192). Guard `dumb-screens.test.ts` ratchets the screens that parse a time or search the log | **Lint** (ratchet): in `*.tsx` outside `design/`, fail when a change adds `Date.parse` or `store.entries.(find\|filter\|some)` beyond today's count (3 and 4 files). The message names `domain/` | today's count is the baseline |
| R11 | *Place with the drawn box* (AGENTS.md) | **Done** (#192). Guard `stylesheets.test.ts` keeps the border-box preflight loaded and refuses `content-box` | **Test** in `src/guards/stylesheets.test.ts`: every rule that sets both `top` and `height` resolves to `box-sizing: border-box` | the blocks Dia places by `top` and `height` (`day/day.css:728`, `:922` set it by hand) |
| R12 | *A sheet says its own failure* (AGENTS.md) | **Done** (#192). The sheets and `ConfirmSheet` take a required `problem`, so a failed delete keeps the sheet open and says so | **Type**: the sheet component takes `problem: string \| null` as a required prop, not an optional one, so a sheet with nowhere to show a failure does not compile | the sheets in `ui/` |
| R13 | *Every answer has an exit* (AGENTS.md) | **Done** (#197, #198). `Remote<T>` (`domain/remote.ts`) is the cloud copy's `phase`, its answers (Restore, Keep, Delete account) and the assistant key's `keyCall`; Conta draws each through a switch the exhaustiveness lint holds, and the error carries its retry | **Type**: one `Remote<T> = idle \| loading \| ok \| { error; retry }` for the cloud copy and inbox screens, rendered through an exhaustive switch, so an error state cannot be left out | `backup/use-cloud-copy.ts`, `inbox/use-assistant-inbox.ts` |
| R14 | *Fail closed in production* (AGENTS.md) | **Done** (#192). `isProduction()` and `devFallback()` in `src/server/environment.ts`; a lint keeps `NODE_ENV` out of the rest of the server and `src/alerts` | **Architecture**: one `devFallback(name, make)` that throws when `NODE_ENV=production`. **Lint**: `process.env.NODE_ENV` only in that helper and in `flag.ts` files | `server/mailer.ts`, `server/index.ts`, `server/session.ts`, `server/cleanup.ts`, `alerts/report.ts` read it directly |
| R15 | *Untrusted keys* (AGENTS.md) | **Dropped** (#192). The lint flagged 26 hits, mostly server-made ids, prefixed keys and array indices, so the rule stays judgment | **Lint** in `src/inbox`, `src/backup`, `src/server`: ban a computed assignment `obj[expr] = …` on a plain object; the message names `Map` or a key prefix | count the offenders first; add only if there are few |
| R16 | *A checked rule can fail* (AGENTS.md, TLA+) | **Done** (#192). `scripts/tlc-mutate.mjs` (`pnpm run tlc:mutate`) with a `mutations.txt` per spec; each named invariant breaks without its guard (5 of 5). Not part of `check`: it needs Java | **Script**: `scripts/tlc-mutate.sh` removes each guard named in an invariant in turn, and expects TLC to fail | `docs/statecharts` |
| R17 | *A new component goes on `/design`* (AGENTS.md, Design) | **Done** (#192). Guard `ui-catalog.test.ts` requires a `/design` card for every component in `src/naptap/ui` | **Test**: every component exported from `src/naptap/ui/*.tsx` appears in `design/catalog.ts` | a new widget in `ui/` |

### Rules that stay in the docs

These need judgment, and no check can see them. Keep each one, and make it more prominent with an
example of the failure, as *Encode Lessons in Structure* says.

- *Second tap, second tab*; *Success after the effect*; *Answer the question that was asked*; *A clear
  waits for the writers that can undo it*; *A new session ends the old one*; *Unproven rows expire*.
  Each already has (or should have) a real-Postgres or component test for the case that bit. The rule
  stays for new cases.
- *Do not read a page whose navigation the test is holding*: an e2e lint cannot see that a route is
  being held.
- *Comments say why*; *Docs record decisions, not features*; *Code says it in the glossary's words*,
  beyond the retired names that `shape.test.ts` already refuses.
- DESIGN.md's *Night dims, never glows*, *Say it, don't flash it*, no countdowns, no centred modal and
  one toast. These are visual. The screenshots step is their check.

### Anti-patterns worth banning

1. **A tick-time `Date` inside a commit** (R1).
2. **Deciding change by identity** (`next === state`) (R2).
3. **A recipe that ignores its argument**, `commit(() => …)`, anywhere in the app (R3).
4. **Equality through `JSON.stringify`** outside `hashState` (R4).
5. **Repair helpers in the core**: `instantAt`, `nextIntervalTimes` and clamps on a stored value
   (R5). New ones are caught by the property test.
6. **`default:` in a switch over a domain union** (R8).
7. **The clock or React in `domain/`** (R9).
8. **Re-spelled literal unions** when a `const` array exists. The lint rule is to ban a string
   literal union type in a file that can import the named type. That is hard to do in general, so
   handle it in review, after finding 9 removes today's copies.
9. **Two parsers for one stored type**. After finding 3, a guard that `inbox/parse.ts` imports
   `entryProblem`.

### Keep the rule table

`/correct` asks for a table in the agent instructions that pairs each rule with what enforces it, and
for dropping a rule once its mistake cannot happen. **Proposal:** in `AGENTS.md` → Review rules, add
an `Enforced by` column (lint rule, guard test, type or "judgment"). Delete *Unchanged is not saved*
once R2 lands, and *Stamp a tap with the clock* once R1 lands, because the structure then holds them.
**Done** in #192: `AGENTS.md` → Review rules is a table with that column, and both rules are gone.

---

## Proposed order of work

Each step is one PR that passes `pnpm run check` on its own. The steps are in an order where each
makes the next one smaller.

1. **`commit((state, at) => …)` and the R1 lint** (finding 1). This fixes 11 call sites (6 taps, 5 saves), and is
   small and mechanical. **Done** in #189.
2. **Side-button tap guard in `ui/`, with a double-tap test** (finding 8, R7). A live violation, and
   small. **Done** in #189 (`ui/flip-tap.tsx`).
3. **The cheap lints**: R3 (extend `commit(() =>`), R4 (`JSON.stringify` equality), R8
   (exhaustiveness and `assertNever`), R9 (no clock or React in `domain/`). Each comes with its
   example in `src/guards/lint-rules.test.ts`. **Done** in #189, without `assertNever`, since the lint
   already refuses a missing case.
4. **`entrySpan` and `openEntry`** (findings 5 and 6, without the phase types yet). This removes the
   copies and fixes the future-start disagreement. Add a test with an inbox-landed sleep two minutes
   ahead. **Done** in #190. A start ahead of the clock now counts as open everywhere.
5. **`entry-rules.ts` and the property test** (finding 3, R6). Decide the paused-feed and
   trailing-pause rules here, and make storage and the inbox call the same function. **Done** in #190.
   Both are valid stored shapes. The inbox still refuses them, as its own policy (ADR 0002).
6. **The `Change` result** (finding 2, R2). It touches about 25 mutators, `commitState`, `inbox/pull.ts`
   and `useFormProblem`. After this, the form can say "refused" and "storage failed" apart.
   **Done** in #191.
7. **Draft parsers at the forms; the core stops repairing** (finding 4, R5). Form by form, starting
   from `breast-times.ts`, which is the model. **Done.** #191 took the times (`instantAt`,
   `nextIntervalTimes` and the clamps went; the form's check and the change's refusal are one
   rule). The follow-up took the text and the amounts: the forms trim (`logger/typed-text.ts`,
   `parseInstantFields`, the baby sheet, the type form) and read an amount as typed, and a change
   refuses a note, name, title or event type name it would have to trim or cut, and an amount it
   would have to round (`isStoredNote`, `isStoredName`, `isStorableAmount`) (#196). #195 took the
   pauses: the sleep and feed pages keep a pause as typed, and Guardar refuses one that does not fit. `entryProblem` holds
   the same rules, so storage loads text into that shape and the inbox refuses a note with spaces
   around it. The one repair left in `domain/log` is outside this step: `saveBaby` keeps the
   stored birth date when the typed one is ahead of today, and the sheet says so.
8. **`FeedPhase` and `TimerPhase`** (finding 5). `NowState.feeding` takes a phase and `sleepId`.
   Screens switch on `phase`. **Done** in #192 for `FeedPhase`. `TimerPhase` was dropped: nothing would
   read it, because a sleep's or timer's two phases are already `endedAt === null`.
9. **`LoggerRoute`, `Sheet` and `Confirm`** (finding 7), and the type tidying (finding 9). **Done** in
   #192.
10. **The longer-tail checks**: R10–R17, then the `Enforced by` column in `AGENTS.md`, removing the
    rules that steps 1 and 6 made structural. **Done** in #192, except R13 (#197 and #198) and R15
    (dropped; see its row).
