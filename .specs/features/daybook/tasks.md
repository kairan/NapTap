# Daybook Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/daybook/design.md`
**Status**: Draft

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: none - strong defaults applied. `AGENTS.md` has no test standard. `README.md` has no testing section. `package.json` has no test script. Existing tests are `src/lib/logic.test.ts` and `src/lib/clock.test.ts` (`node:test`, `node:assert/strict`, co-located with domain modules). They use extensionless imports, so `node --experimental-strip-types --test` cannot resolve them. Daybook tests import with a `.ts` suffix so the quick gate runs under Node 22. No e2e runner exists. Screen checks stay on the build gate plus the browser pass in T22.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Domain (`time`, `i18n`, `log`, `view`, `commit`) | unit | All branches; 1:1 to the spec acceptance criteria those modules own; every listed edge case has a test | `src/daybook/*.test.ts` | `node --experimental-strip-types --test src/daybook/*.test.ts` |
| Storage | unit | Key parse paths, corrupt save, write failure, and isolation from `naptap.v1` | `src/daybook/storage.test.ts` | `node --experimental-strip-types --test src/daybook/*.test.ts` |
| UI screen / route | none | Build gate only. Spec strings and transitions are asserted in the domain tests. T22 walks the page in the browser | - | build gate only |
| Types | none | Build gate only | `src/daybook/types.ts` | build gate only |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | After tasks with unit tests, and after UI tasks that must not break those tests | `node --experimental-strip-types --test src/daybook/*.test.ts` |
| Full | Not used. This repo has no e2e runner | - |
| Build | Entity-only tasks, and the last task of each UI phase | `npm run lint && npm run build` |

---

## Execution Plan

Phases are ordered and run sequentially. Tasks inside a phase run in order.

### Phase 1: Foundation

Types, copy, calendar math, and the save format.

```
T1 → T2 → T3 → T4
```

### Phase 2: Rules

Sleep, breast, instant logs, and the derived day view.

```
T5 → T6 → T7 → T8
```

### Phase 3: Runtime chrome

Commit, store, glyphs, and the day strip.

```
T9 → T10 → T11 → T12
```

### Phase 4: Loggers and home

Baby, language, the three instant forms, both timers, and the home.

```
T13 → T14 → T15 → T16 → T17 → T18
```

### Phase 5: Assembly

Timeline, shell, client root, and the route.

```
T19 → T20 → T21 → T22
```

---

## Task Breakdown

### Phase 1

### T1: Add daybook types

**What**: Export the state and entry types from the design, including side runs and locale.
**Where**: `src/daybook/types.ts`
**Depends on**: None
**Reuses**: none
**Requirement**: DAYBOOK-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `DaybookState`, `DaybookEntry`, `SideRun`, `Locale`, `DoseUnit`, and `DiaperCondition` match the design
- [x] Gate check passes: `npm run lint && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `feat(daybook): add daybook state types`

---

### T2: Add calendar and duration copy

**What**: Format age, ago, clock, duration, and the home date line in Portuguese and English.
**Where**: `src/daybook/time.ts`
**Depends on**: T1
**Reuses**: `startOfDay` and `isBirthDate` from `src/lib/time.ts`
**Requirement**: DAYBOOK-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Birth `2026-04-22` and local today `2026-09-28` yield 5 months, 6 days, and week 23
- [x] Ago text matches `há <1min`, `há 2h 25min`, and `há 4d 5h`, plus the English forms
- [x] `1h 19min`, `7min 10seg`, `44seg`, and 24-hour `HH:MM` match the spec
- [x] `src/daybook/time.test.ts` has at least 10 tests passing
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(daybook): format age clocks and durations`

---

### T3: Add the Portuguese and English catalog

**What**: Centralize every user-visible spec string, including side letters and the two failure sentences.
**Where**: `src/daybook/i18n.ts`
**Depends on**: T2
**Reuses**: none
**Requirement**: DAYBOOK-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Portuguese and English catalogs include nav labels, timer verbs, prediction title and body, diaper choices, recovered notice, and save-failed notice
- [x] Side letters are E/D in Portuguese and L/R in English
- [x] The prediction body contains no clock time
- [x] `src/daybook/i18n.test.ts` has at least 8 tests passing
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(daybook): add portuguese and english copy`

---

### T4: Persist the daybook key

**What**: Parse and save `naptap.daybook.v1` without touching `naptap.v1`.
**Where**: `src/daybook/storage.ts`
**Depends on**: T3
**Reuses**: the drop-bad-rows style of `src/lib/storage.ts`, not its functions
**Requirement**: DAYBOOK-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] A missing key loads an empty state and `recovered: false`
- [x] Unreadable JSON loads empty and `recovered: true`
- [x] Unknown kinds, duplicate ids, and a breast entry with two open runs are dropped
- [x] A missing locale parses as `pt`
- [x] `saveDaybook` returns false when `setItem` throws and does not write `naptap.v1`
- [x] `src/daybook/storage.test.ts` has at least 9 tests passing
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(daybook): persist the daybook log`

---

### Phase 2

### T5: Time a sleep in the log

**What**: Pure sleep start, stop, save, and delete.
**Where**: `src/daybook/log.ts`
**Depends on**: T4
**Reuses**: none from `src/lib/entries.ts`
**Requirement**: DAYBOOK-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Starting a sleep creates one open sleep at `now`
- [x] Starting again returns the same state
- [x] Stop sets `endedAt` to `now`
- [x] A future start, or a start after the end, keeps the previous start
- [x] Save stores a trimmed note cut at 3000 characters and leaves an open sleep open
- [x] Moving the start 10 minutes earlier is kept and included in the duration
- [x] Delete removes that sleep
- [x] `src/daybook/log.test.ts` has at least 8 tests passing
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(daybook): time sleep in the log`

---

### T6: Time one breast session

**What**: Add side start, switch, pause, and save on top of the sleep log.
**Where**: `src/daybook/log.ts`
**Depends on**: T5
**Reuses**: `src/daybook/log.ts`
**Requirement**: DAYBOOK-05

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Starting the left side creates one session and does not advance the right side
- [x] Starting the right side while the left runs pauses the left and starts the right
- [x] Pressing the side that is already running returns the same state
- [x] A second open breast session is not created
- [x] Session duration is the sum of the runs
- [x] Save while a side runs leaves `endedAt` null
- [x] Save while both sides are paused sets `endedAt` to the latest run end
- [x] A right-only run of 7 minutes and 10 seconds reports that total
- [x] `src/daybook/log.test.ts` has at least 16 tests passing
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(daybook): time one breast session`

---

### T7: Log instant care and the baby

**What**: Add medicine, diaper, health, baby profile, and locale commands.
**Where**: `src/daybook/log.ts`
**Depends on**: T6
**Reuses**: `isBirthDate` from `src/lib/time.ts`
**Requirement**: DAYBOOK-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] "Vitamina D", amount 2, unit `drops`, at 13:53 creates one medicine entry
- [x] A blank medicine name, a blank health title, a missing diaper choice, and an amount of 0, negative, or above 10000 create nothing
- [x] A future birth date keeps the previous birth date
- [x] Name and titles trim and cut at 80 characters
- [x] `setLocale` stores `en` and `pt`
- [x] `src/daybook/log.test.ts` has at least 27 tests passing
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(daybook): log medicine diaper and health`

---

### T8: Derive the home and the timeline

**What**: Pure labels, counts, row order, and day strips.
**Where**: `src/daybook/view.ts`
**Depends on**: T7
**Reuses**: `dayKey`, `startOfDay`, and `isSameDay` from `src/lib/time.ts`
**Requirement**: DAYBOOK-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] A kind with no entries has a null circle label
- [x] Ago labels, the running `44seg (E)` / `44sec (L)` label, the date line, the age line, and the empty-birth line match the spec
- [x] The prediction copy has no clock time and no countdown
- [x] Today counts of 5, 6, and 1 omit diaper and health
- [x] Open sessions sort above completed rows, newer start first, including when sleep and breast are both open
- [x] A sleep starting at 14:41 has `sun: true`. A sleep starting at 20:00 does not
- [x] Timeline days are newest first, today is present even with no entries, a medicine filter hides other marks and empty days, and a pinned empty day stays
- [x] An open sleep bar extends to `now`. A sleep that crosses midnight is clipped per local day
- [x] `src/daybook/view.test.ts` has at least 16 tests passing
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(daybook): derive the day and timeline`

---

### Phase 3

### T9: Commit only after a successful write

**What**: Apply a recipe to memory only when `saveDaybook` returns true.
**Where**: `src/daybook/commit.ts`
**Depends on**: T8
**Reuses**: `saveDaybook` from `src/daybook/storage.ts`
**Requirement**: DAYBOOK-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] A true save replaces memory and clears the save error
- [x] A false save keeps the previous memory and sets the save error
- [x] A recipe that returns the same state does not call save
- [x] `src/daybook/commit.test.ts` has at least 3 tests passing
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(daybook): keep memory until the save succeeds`

---

### T10: Mount the daybook store

**What**: Subscribe the snapshot, tick `now` each second, and commit through `commit.ts`.
**Where**: `src/daybook/store.tsx`
**Depends on**: T9
**Reuses**: the `useSyncExternalStore` shape in `src/components/tracker.tsx`, not the module
**Requirement**: DAYBOOK-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `useDaybook` exposes `now`, `ready`, `recovered`, `saveError`, `store`, and `commit`
- [x] The server snapshot is empty and not recovered
- [x] A failed write does not change `store` and sets `saveError`
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): mount the daybook store`

---

### T11: Draw activity glyphs

**What**: Colored sleep, breast, medicine, diaper, and health marks.
**Where**: `src/daybook/activity-glyph.tsx`
**Depends on**: T10
**Reuses**: `lucide-react` and `cn`
**Requirement**: DAYBOOK-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Each kind has a distinct color on the daybook root, not in `:root`
- [x] Circle and row sizes both render
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): draw activity glyphs`

---

### T12: Draw one day strip

**What**: A 24-hour strip with even-hour labels, sleep bars, point marks, and the now line.
**Where**: `src/daybook/day-strip.tsx`
**Depends on**: T11
**Reuses**: `StripDay` from `src/daybook/view.ts`
**Requirement**: DAYBOOK-07

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Labels are 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, and 22
- [x] Bar and mark positions use `minutes / 1440`
- [x] The now line renders only when `showNow` is true
- [x] Gate check passes: `npm run lint && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `feat(daybook): draw the day strip`

---

### Phase 4

### T13: Edit the baby

**What**: Dialog for name and birth date.
**Where**: `src/daybook/baby-dialog.tsx`
**Depends on**: T12
**Reuses**: `Input`, `Label`, and `Button` from `src/components/ui/`
**Requirement**: DAYBOOK-08

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Save calls `saveBaby`
- [x] A future birth date leaves the stored date unchanged and the dialog shows that stored date
- [x] An empty name is allowed
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): edit the baby profile`

---

### T14: Switch language on Conta

**What**: Account screen with Português and English only.
**Where**: `src/daybook/account-screen.tsx`
**Depends on**: T13
**Reuses**: `Button` and `t` from `src/daybook/i18n.ts`
**Requirement**: DAYBOOK-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] The screen shows only those two choices
- [x] Choosing one calls `setLocale` and the label copy follows the catalog
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): switch language on conta`

---

### T15: Log medicine, diaper, and health

**What**: One instant form for the three non-timer kinds.
**Where**: `src/daybook/instant-screen.tsx`
**Depends on**: T14
**Reuses**: `Button`, `Input`, `Textarea`, and `createInstant`
**Requirement**: DAYBOOK-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Medicine shows name, amount, unit, time, and notes, and no running timer
- [x] Diaper choices use the catalog labels
- [x] Health shows title, time, and notes
- [x] Invalid Guardar stays on the form
- [x] Trash and back leave no entry
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): log instant care entries`

---

### T16: Build the sleep logger

**What**: Idle start, running timer, stop, note, start edit, and trash.
**Where**: `src/daybook/sleep-screen.tsx`
**Depends on**: T15
**Reuses**: `Button`, `Textarea`, and the sleep commands in `src/daybook/log.ts`
**Requirement**: DAYBOOK-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Idle shows Iniciar or Start. Running shows Em curso or In progress, the live duration, and the start
- [x] Parar or Stop commits the end. Guardar returns home. An open sleep stays open
- [x] The note counter shows `{n}/3000`
- [x] Group, attachments, and plus do not change the log
- [x] Trash deletes the sleep and returns home
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): build the sleep logger`

---

### T17: Build the breast logger

**What**: One session screen with left and right controls.
**Where**: `src/daybook/breast-screen.tsx`
**Depends on**: T16
**Reuses**: `Button`, `Textarea`, and the breast commands in `src/daybook/log.ts`
**Requirement**: DAYBOOK-05

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Idle controls read `(E) Iniciar` and `(D) Iniciar`, or `(L) Start` and `(R) Start`
- [x] The running side reads Parar or Stop. The other side reads Retomar or Resume
- [x] Guardar while a side runs leaves the session open and closes the screen
- [x] Guardar while both sides are paused completes the session
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): build the breast logger`

---

### T18: Build the home day view

**What**: Header, circles, date, strip, prediction card, age, counts, and the list.
**Where**: `src/daybook/home-screen.tsx`
**Depends on**: T17
**Reuses**: `homeModel` from `src/daybook/view.ts`, `DayStrip`, and `ActivityGlyph`
**Requirement**: DAYBOOK-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] The screen renders the view model rather than recomputing labels
- [x] Circle presses open a logger and do not create an entry
- [x] The open breast row has inline pause and resume
- [x] Completed rows do not open an editor
- [x] Search, bell, comment, and download do not change state
- [x] Gate check passes: `npm run lint && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `feat(daybook): build the home day view`

---

### Phase 5

### T19: Build the timeline

**What**: Newest-first strips, one filter, and a native date jump.
**Where**: `src/daybook/timeline-screen.tsx`
**Depends on**: T18
**Reuses**: `timelineDays` and `DayStrip`
**Requirement**: DAYBOOK-07

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] The title comes from the catalog. There is no paywall and no syringe filter
- [x] The medicine filter and the X control call `timelineDays` with that filter
- [x] The date input sets `pinnedDay`
- [x] Download does not change the log
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): build the timeline`

---

### T20: Assemble the shell

**What**: Tabs, loggers, inert destinations, and the document language.
**Where**: `src/daybook/shell.tsx`
**Depends on**: T19
**Reuses**: the screen components from T13 through T19
**Requirement**: DAYBOOK-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Bottom labels match the catalog for Início, Estatísticas, Linha de tempo, Desenvolvimento, and Conta
- [x] Statistics and Development do not change the tab
- [x] Back closes the logger and leaves an open session open
- [x] The avatar and the empty age line open the baby dialog
- [x] While mounted, `documentElement.lang` is `pt` or `en`, and unmount restores `en`
- [x] A recovered load shows the catalog notice. `saveError` shows the catalog save sentence
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): assemble the daybook shell`

---

### T21: Add the client root

**What**: Provider plus shell, with no NapTap tracker import.
**Where**: `src/daybook/app.tsx`
**Depends on**: T20
**Reuses**: `DaybookProvider` and `DaybookShell`
**Requirement**: DAYBOOK-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `DaybookApp` renders the provider and the shell
- [x] The file does not import `@/components/tracker` or `@/lib/storage`
- [x] Gate check passes: `node --experimental-strip-types --test src/daybook/*.test.ts`

**Tests**: none
**Gate**: quick

**Commit**: `feat(daybook): add the daybook client root`

---

### T22: Serve the daybook route

**What**: Serve Daybook as the app home and confirm the page against the spec in the browser.
**Where**: `src/app/(home)/page.tsx` (originally `src/app/daybook/page.tsx`; Daybook later moved to `/`, with `/daybook` redirecting permanently and legacy NapTap at `/legacy`)
**Depends on**: T21
**Reuses**: the pattern in `src/app/page.tsx`
**Requirement**: DAYBOOK-01

**Tools**:

- MCP: `cursor-ide-browser`
- Skill: NONE

**Done when**:

- [x] `/` renders `DaybookApp`. `/legacy` renders `NapTapApp`. `/daybook` redirects to `/`
- [x] First visit is Portuguese. Conta switches to English and a reload keeps English
- [x] A sleep and a left-then-right feed can be started, stopped, and seen on the home and the timeline
- [x] Medicine "Vitamina D" at 2 drops, a diaper, and a health title appear on the home
- [x] The prediction card has no clock time. Inert controls do not change the entry count
- [x] Gate check passes: `npm run lint && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `feat(daybook): serve the daybook route`

---

## Phase Execution Map

Phases run in sequence. Tasks inside a phase run in order. A task in a later phase depends on the last task of the previous phase. Those cross-phase edges are not drawn here.

```
Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5
```

```
T1 → T2 → T3 → T4
```

```
T5 → T6 → T7 → T8
```

```
T9 → T10 → T11 → T12
```

```
T13 → T14 → T15 → T16 → T17 → T18
```

```
T19 → T20 → T21 → T22
```

Execution is sequential. There is no intra-phase parallelism.

At Execute, pack whole phases into batches of about 7 tasks. This feature is 22 tasks, so the packing is Phase 1+2 (8), Phase 3+4 (10), and Phase 5 (4). Offer batch sub-agents before the first batch because that is more than one batch. Do not split a phase across workers.

---

## Task Granularity Check

| Task | Scope | Status |
| --- | --- | --- |
| T1: Add daybook types | 1 file | ✅ Granular |
| T2: Add calendar and duration copy | 1 module plus its unit tests | ✅ Granular |
| T3: Add the Portuguese and English catalog | 1 module plus its unit tests | ✅ Granular |
| T4: Persist the daybook key | 1 module plus its unit tests | ✅ Granular |
| T5: Time a sleep in the log | 1 module plus its unit tests | ✅ Granular |
| T6: Time one breast session | 1 file modification plus tests | ✅ Granular |
| T7: Log instant care and the baby | 1 file modification plus tests | ✅ Granular |
| T8: Derive the home and the timeline | 1 module plus its unit tests | ✅ Granular |
| T9: Commit only after a successful write | 1 module plus its unit tests | ✅ Granular |
| T10: Mount the daybook store | 1 component | ✅ Granular |
| T11: Draw activity glyphs | 1 component | ✅ Granular |
| T12: Draw one day strip | 1 component | ✅ Granular |
| T13: Edit the baby | 1 component | ✅ Granular |
| T14: Switch language on Conta | 1 component | ✅ Granular |
| T15: Log medicine, diaper, and health | 1 component | ✅ Granular |
| T16: Build the sleep logger | 1 component | ✅ Granular |
| T17: Build the breast logger | 1 component | ✅ Granular |
| T18: Build the home day view | 1 component | ✅ Granular |
| T19: Build the timeline | 1 component | ✅ Granular |
| T20: Assemble the shell | 1 component | ✅ Granular |
| T21: Add the client root | 1 component | ✅ Granular |
| T22: Serve the daybook route | 1 route | ✅ Granular |

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| --- | --- | --- | --- |
| T1 | None | start of Phase 1 chain | ✅ Match |
| T2 | T1 | T1 → T2 | ✅ Match |
| T3 | T2 | T2 → T3 | ✅ Match |
| T4 | T3 | T3 → T4 | ✅ Match |
| T5 | T4 | cross-phase, not drawn | ✅ Match |
| T6 | T5 | T5 → T6 | ✅ Match |
| T7 | T6 | T6 → T7 | ✅ Match |
| T8 | T7 | T7 → T8 | ✅ Match |
| T9 | T8 | cross-phase, not drawn | ✅ Match |
| T10 | T9 | T9 → T10 | ✅ Match |
| T11 | T10 | T10 → T11 | ✅ Match |
| T12 | T11 | T11 → T12 | ✅ Match |
| T13 | T12 | cross-phase, not drawn | ✅ Match |
| T14 | T13 | T13 → T14 | ✅ Match |
| T15 | T14 | T14 → T15 | ✅ Match |
| T16 | T15 | T15 → T16 | ✅ Match |
| T17 | T16 | T16 → T17 | ✅ Match |
| T18 | T17 | T17 → T18 | ✅ Match |
| T19 | T18 | cross-phase, not drawn | ✅ Match |
| T20 | T19 | T19 → T20 | ✅ Match |
| T21 | T20 | T20 → T21 | ✅ Match |
| T22 | T21 | T21 → T22 | ✅ Match |

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| --- | --- | --- | --- | --- |
| T1: Add daybook types | Types | none | none | ✅ OK |
| T2: Add calendar and duration copy | Domain | unit | unit | ✅ OK |
| T3: Add the Portuguese and English catalog | Domain | unit | unit | ✅ OK |
| T4: Persist the daybook key | Storage | unit | unit | ✅ OK |
| T5: Time a sleep in the log | Domain | unit | unit | ✅ OK |
| T6: Time one breast session | Domain | unit | unit | ✅ OK |
| T7: Log instant care and the baby | Domain | unit | unit | ✅ OK |
| T8: Derive the home and the timeline | Domain | unit | unit | ✅ OK |
| T9: Commit only after a successful write | Domain | unit | unit | ✅ OK |
| T10: Mount the daybook store | UI screen | none | none | ✅ OK |
| T11: Draw activity glyphs | UI screen | none | none | ✅ OK |
| T12: Draw one day strip | UI screen | none | none | ✅ OK |
| T13: Edit the baby | UI screen | none | none | ✅ OK |
| T14: Switch language on Conta | UI screen | none | none | ✅ OK |
| T15: Log medicine, diaper, and health | UI screen | none | none | ✅ OK |
| T16: Build the sleep logger | UI screen | none | none | ✅ OK |
| T17: Build the breast logger | UI screen | none | none | ✅ OK |
| T18: Build the home day view | UI screen | none | none | ✅ OK |
| T19: Build the timeline | UI screen | none | none | ✅ OK |
| T20: Assemble the shell | UI screen | none | none | ✅ OK |
| T21: Add the client root | UI screen | none | none | ✅ OK |
| T22: Serve the daybook route | UI route | none | none | ✅ OK |

## Fix Tasks

Verifier FAIL follow-up (validation.md Fix 1–3).

### F1 — storage isolation

- [x] Successful `saveDaybook` writes `naptap.daybook.v1` only, never `naptap.v1`
- [x] `loadDaybook` on missing key never calls `getItem("naptap.v1")`
- [x] `DAYBOOK_KEY === "naptap.daybook.v1"`
- [x] Save locale `en` then `loadDaybook` returns `locale: "en"`
- [x] Browser language `en` with no saved key still returns `locale: "pt"`

### F2 — domain row and timeline outcomes

- [x] English completed breast circle ends with `(R)`
- [x] English open breast row value is `In progress`
- [x] Dirty diaper home row shows time and `Suja` / `Dirty`
- [x] Health `Consulta` home row shows title and time
- [x] Medicine filter hides sleep-only day; `"all"` restores sleep bar
- [x] Breast, diaper, and health marks on the same local day
- [x] Strip weekday `segunda` / `Monday` for Mon 28 Sep 2026

### F3 — screen outcomes

- [x] Note counter `0/3000` and `3000/3000` with capped draft
- [x] Baby initial `I` for Isaac; no letter for empty name
- [x] `tsx` devDependency and `screens.test.tsx` gate
- [x] `/` renders DaybookApp; `/legacy` renders NapTapApp not DaybookApp; `/daybook` redirects to `/`
- [x] Home PT prediction card strings without clock time
- [x] Header Isaac + `I`; search and bell present; empty name has no initial
- [x] Account shows only Português and English
- [x] Sleep idle/running PT and EN strings; running note counter
- [x] Breast idle `(E)/(D) Iniciar`
- [x] Timeline title, date input, hour labels; no paywall/syringe
- [x] Shell bottom nav five PT labels
- [x] Recovered and saveError notices
- [x] Inert controls marked `data-inert="true"` without handlers

### F4 — domain assertions

- [x] `circleLabel` for sleep ended 30s ago shows `há <1min` / `<1min ago`
- [x] `circleLabel` for sleep ended 4d 5h ago shows `há 4d 5h` / `4d 5h ago`
- [x] Two completed sleeps newest-first; open row stays above both
- [x] `createInstant` rejects `Number.NaN` and `Number("abc")` amounts

### F5 — the screen gaps

- [x] Home day strip hours 2..22 plus `data-now-mark="true"`; absent when `showNow={false}`
- [x] Home header green `oklch(0.62_0.14_145)`
- [x] Home open left breast inline `Parar`/`Retomar` and `Stop`/`Resume`
- [x] Shell EN nav; Home EN prediction copy; Timeline EN title; Account language names
- [x] Breast idle/running PT and EN labels on screen
- [x] Running sleep shows duration, `datetime-local`, and `Em curso...`
- [x] InstantScreen medicine and diaper fields; no running timer copy
- [x] Timeline inert download, five glyph classes, no upsell/crown
- [x] BabyDialog name and birth fields; home avatar `data-action="edit-baby"`
- [x] Click tests for sleep back/trash/inert, instant trash, inline resume, avatar, Guardar
- [x] `happy-dom` devDependency and `screens-click.test.tsx`
