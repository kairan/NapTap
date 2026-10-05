# PRD: Daybook home redesign ("Paper board" direction)

| | |
| --- | --- |
| **Status** | Draft. Needs your decisions on the open questions at the end |
| **Date** | 5 October 2026 |
| **Product** | NapTap, the Daybook app (served at `/` on `main`) |
| **Based on** | `docs/prd/daybook-as-built.md` (`main` at `9ee2b8f`, after PR #6), and design rounds 1 and 2 in `design/explore/` |
| **Proposed direction** | D "Paper board" as the home, E's automatic night mode, and F's week chart as a new Statistics tab |

---

## TL;DR

- Daybook already records the right things reliably: sleep, breastfeeding by side, medicine, diaper, and health, saved locally in Portuguese or English. The problem is the home screen, not the data.
- Today the home answers *"what happened?"* but not *"what is happening now?"*. Even a wet diaper takes three taps and a full-screen form, and nothing is adapted for 3am use.
- You liked B (Day journal) and C (Rhythm board) from round 1. D merges them, so this PRD proposes D as the new home: a live "Agora" card with a 24-hour dial, one-tap tiles, and a "Hoje" journal that shows wake windows.
- Two ideas come from the other round-2 options. E contributes an automatic dim palette while the baby sleeps. F's 7-day chart becomes a **new** Statistics tab. That tab is **not on screen today** (removed in PR #6 along with Desenvolvimento, search, and the bell). Do not restyle a dead button that is no longer there.
- No storage or schema change is needed. The work is new pure view logic, a new visual layer, one-tap logging with undo, and screen tests.

---

## 1. Where the product is today (findings from the code)

### 1.1 Product shape

- **Who and where:** one child, one phone, parents often logging at night with one hand. There is no account and no cloud sync.
- **Two apps in one Next.js project (on `main`):**
  - **Daybook** at `/` is the default app. It saves under the `naptap.daybook.v1` key.
  - **Legacy NapTap** is at `/legacy` and saves under `naptap.v1`. Daybook never writes to that key.
  - If the legacy log has data and Daybook is still empty, Daybook shows a one-time banner linking to `/legacy`.
  - Old `/daybook` URLs redirect permanently to `/`.
- **Language:** Portuguese (pt-PT) by default, with English as the alternative. Every visible string comes from one catalog. Breast sides read E/D in Portuguese and L/R in English.

### 1.2 What Daybook records

| Kind | How it is logged | Data |
| --- | --- | --- |
| Sleep | Timer: start, stop, edit start/end | start, end (open while running), note |
| Breastfeeding | Timer with left/right side runs, pause and resume | session start/end, a list of side runs, note |
| Medicine | Instant form | name, amount (above 0, up to 10 000), unit (drops or ml), time, note |
| Diaper | Instant form | condition (wet, dirty, or both), time, note |
| Health | Instant form | title, time, note |
| Baby | Dialog | name, birth date (cannot be in the future) |

Notes are capped at 3 000 characters, and names and titles at 80. At most one sleep and one breast session can be open at a time.

### 1.3 Current screens

Baseline: `main` at `9ee2b8f` after PR #6. Details in `daybook-as-built.md`. Redesign work starts from this shell, not from the older five-tab chrome.

- **Home:**
  - A green header with the avatar and the baby's name. There is no search icon and no notification (bell) icon.
  - A row of five small activity circles labelled "há 2h 25min", or "44seg (E)" while running.
  - A date line with previous, next, and today (tapping the date returns to today).
  - A dark 24-hour day strip.
  - A static "Previsões de sono" card. By spec it contains no clock time and no countdown.
  - A collapsible age line with the day's totals.
  - The entry list, with open sessions on top and inline Parar/Retomar for an open breast session.
- **Timeline:** newest-first day strips, with filters by kind and a date jump.
- **Loggers:** tapping a circle opens a full-screen logger. Nothing is saved until Iniciar or Guardar. The idle sleep screen also has a past-sleep form (start and end). Leaving with unsaved edits asks whether to discard or save. Deleting an existing entry asks first.
- **Conta:** a language switch only.
- **Bottom navigation:** Início, Linha de tempo, and Conta. The bar is hidden while a logger is open.
- **Removed on `main` (PR #6), do not bring back:** the Estatísticas and Desenvolvimento tabs, search, bell, comment, download, group, attachments, and plus. Catalog keys for Statistics, Development, Group, and Attachments still exist and are unused.

### 1.4 Engineering foundations worth keeping

- **Pure, tested domain logic:** the log (all commands), the view (all labels, rows, and strips), time formatting, the catalog, and storage are plain functions with unit tests.
- **No silent data loss:**
  - Memory only changes after the write to local storage succeeds. A failed save shows "Não foi possível guardar neste telemóvel."
  - An unreadable save is cleared, with a notice.
- **Screen tests already exist:** they run in happy-dom and cover clicks and transitions.
- **On `main`:** Vitest, plus CI that runs lint, typecheck, and tests on every pull request.
- **Prior art in legacy NapTap:** an age-based wake-window table (45 min under 1 month, 2 h at 4–6 months, up to 5 h past 18 months), a "next nap" estimate, a 24-hour clock, and a stats screen.

### 1.5 Branch state

The local `feat/daybook` branch is stale. `main` is newer and already includes Daybook at `/`, day paging on the home, the legacy banner, Vitest, CI, and the PR #6 corrections (past-sleep form, delete confirmation, and the removed placeholder controls). **The redesign should start from `main`.**

### 1.6 Gaps the code reveals

1. **Logging is slow for the most common actions.** A wet diaper takes at least three taps (open, choose, Guardar) plus a screen transition. The original NapTap README promised "one tap".
2. **The home never states the current status outright.** "Awake for 2h 40" or "asleep for 28 min" is the most-asked question at night. Today it only appears as 14 px text under a circle.
3. **No wake windows.** The time awake between sleeps, which parents use to time naps, is never shown, although the data to compute it is already there.
4. **No next-side hint for breastfeeding.** Parents have to remember which side came last.
5. **The prediction card is filler.** It repeats the same sentence every time.
6. **No treatment for night use.** The look is the same at 3am as at noon.
7. **No Statistics view.** The Estatísticas tab was removed on `main` (PR #6). There is still no view of patterns across several days.

---

## 2. Design exploration summary

All mockups use the real sample day (Isaac, born 22 April 2026, Monday 28 September at 18:40), in Portuguese, in three states: awake, sleeping, and feeding.

| Round | Option | Idea | Outcome |
| --- | --- | --- | --- |
| 1 | A: Night light | Warm amber, one large status, big thumb buttons, no tab bar | Not chosen |
| 1 | B: Day journal | Light paper look with serif type, a vertical 24-hour day view, wake-window gaps, and a "+" quick-log sheet | **Liked** |
| 1 | C: Rhythm board | A dark bento grid, a 24-hour dial with sleep arcs, tiles that log in one tap, and a 7-day rhythm | **Liked** |
| 2 | D: Paper board | B's paper look combined with C's dial and tiles, plus a "Hoje" journal grouped by part of the day with wake windows | **Proposed home** |
| 2 | E: Sky | The background follows the time of day, the day drawn as a sun path, glass cards, and an automatic night sky while the baby sleeps | Use its **night mode** |
| 2 | F: Week chart | Clean white with indigo and pink, and a 7-day sleep chart as the main view | Use it for **Statistics** |

**What B and C have in common, and therefore what to keep:** a visual rhythm of the day (a timeline or a dial), wake windows, one-tap logging, and a calm, polished look. A's "giant buttons only" approach was dropped, but its lesson about thumb reach carries over into the tile layout.

---

## Problem Statement

I'm a parent tracking my baby's sleep and feeds on my phone, often at night with the baby in one arm. When I open Daybook, I want to know straight away whether the baby has been awake too long, how long ago the last feed was, and which side is next. The app makes me read small labels and work it out myself. Logging something simple like a wet diaper takes three taps and a full-screen form, which is a lot when I'm half asleep. At 3am the bright screen wakes me up more than it should. I can see what happened today, but nothing shows me whether this week's sleep is getting better or worse. There is no Statistics screen (that tab was removed, not left as a dead button).

## Solution

A redesigned Daybook home built around one question, *"what's happening now and what do I do next?"*, in the warm paper style of options B and D.

**Home, top to bottom:**

1. **Header:** a serif date ("Segunda, 28 set."), the baby's name, the age line ("5 meses e 6 dias · semana 23"), and the avatar. Day paging stays (Hoje, Ontem, previous and next).
2. **"Agora" card:**
   - The live state in large numbers: ACORDADO 2h 40, A DORMIR 28:00, or A MAMAR · E 9:00.
   - When it started ("desde as 16:00").
   - A 24-hour dial with sleep arcs, feed ticks, and a now marker.
   - The main action for that state (Dormir, Acordou, or Terminar).
   - An optional gauge comparing time awake with the typical range for the baby's age (see the open decisions).
3. **One-tap tiles:**
   - **Sono:** today's total and count, plus a start/stop button.
   - **Mamada:** E and D buttons with the next side marked PRÓXIMO, and how long since the last feed.
   - **Fralda:** Molhada, Suja, and Ambas buttons.
   - **Medicine:** repeats the last dose (for example Vitamina D · 2 gotas).
   - **Saúde:** opens the form.
   - Every one-tap log shows a short "Registado · Desfazer" toast.
4. **"Hoje" journal:**
   - Entries grouped by part of the day (Ontem à noite, Madrugada, Manhã, Tarde, Noite), newest first, with running sessions pinned to the top.
   - A wake-window line between consecutive sleeps ("acordado 2h 26").
   - Tapping an entry opens the existing editor.
5. **Bottom tabs:** Início, Linha de tempo, and Conta, plus a **new** Estatísticas tab with the week chart. Desenvolvimento stays absent until it exists. Do not restore search, the bell, or the other inert chrome that PR #6 already removed.

**Night mode (from E):** while a sleep is running, the whole app switches to a dim, warm, low-contrast palette with no bright whites, so a 3am check doesn't wake anyone up. The palette returns to day when the sleep ends.

**Statistics (from F):** a 7-day sleep chart with one column per day, today's column live and wider, feed and diaper marks, per-day totals, and the 7-day average.

**Unchanged:** the data, the storage key, the full-screen editors (used for corrections, notes, and back-dating), the Linha de tempo screen, Conta, language switching, and every reliability rule.

---

## User Stories

### Seeing the current state

1. As a parent, I want the home to show in large numbers whether the baby is awake, asleep, or feeding, so that I know the situation at a glance.
2. As a parent, I want the time awake to tick live from the end of the last sleep, so that I can tell when a nap is due.
3. As a parent, I want the time asleep to tick live while a sleep is running, so that I know how long the nap has lasted.
4. As a parent, I want to see which side is feeding and for how long while a breast session runs, so that I can switch at the right moment.
5. As a parent, I want to see when the current state began ("desde as 16:00"), so that I can tell other carers accurately.
6. As a parent, I want to see how long ago the last feed was, without opening anything, so that I can judge whether the baby is hungry.
7. As a parent, I want a 24-hour dial with today's sleeps and feeds, so that I can see the shape of the day in one image.
8. As a parent, I want a now marker on the dial, so that I can tell where we are in the day.
9. As a parent, I want the main action for the current state on the status card (Dormir, Acordou, Terminar), so that the obvious next step is one tap away.
10. As a parent, I want to compare time awake with what is typical for my baby's age, without any clock-time prediction, so that I get guidance without false precision. *(Depends on decision 2.)*

### One-tap logging

11. As a parent, I want to start a sleep with one tap, so that I can log it while settling the baby.
12. As a parent, I want to end a running sleep with one tap, so that I log the wake-up the moment it happens.
13. As a parent, I want to start the left or right breast with one tap, so that I don't navigate a form while holding the baby.
14. As a parent, I want the next breast side marked PRÓXIMO, based on the last side used, so that I alternate sides without remembering.
15. As a parent, I want to log a wet, dirty, or both diaper with one tap, so that diaper changes take a second to record.
16. As a parent, I want to repeat the last medicine dose with one tap, so that a daily vitamin D drop is effortless.
17. As a parent, I want a short "Desfazer" option after every one-tap log, so that a mis-tap in the dark is easy to reverse.
18. As a parent, I want the full form still available from each tile, so that I can add notes, change the time, or log an unusual dose.
19. As a parent, I want a health entry to open the form, since it always needs a title, so that I don't create empty records.
20. As a parent, I want the tiles to reach my thumb on a phone held in one hand, so that I don't need two hands to log.

### Breastfeeding

21. As a parent, I want to pause and resume a side from the home, so that burping or a short break doesn't create a new session.
22. As a parent, I want switching sides to pause the current side and start the other in one tap, so that the times per side stay correct.
23. As a parent, I want to end a feed from the home, so that I don't need to open the full logger.
24. As a parent, I want completed feeds to show the time on each side, so that I can tell how much the baby fed on each.

### The "Hoje" journal

25. As a parent, I want today's entries grouped by part of the day (Madrugada, Manhã, Tarde, Noite), so that a long day is easy to scan.
26. As a parent, I want last night's sleep shown as "Ontem à noite" when it started before midnight, so that the night reads as one block.
27. As a parent, I want the wake window between consecutive sleeps shown in the journal, so that I can spot over-tired stretches.
28. As a parent, I want running sessions pinned at the top of the journal, so that I can find them immediately.
29. As a parent, I want naps and night sleep labelled differently (Soneca vs Noite), so that I can tell them apart in the list.
30. As a parent, I want to tap any entry to edit or delete it, so that I can fix mistakes.
31. As a parent, I want to page to yesterday and earlier days from the home, so that I can check what happened before.

### Night use

32. As a parent checking on a sleeping baby at night, I want the screen to dim automatically while a sleep runs, so that the light doesn't wake me or the baby fully.
33. As a parent, I want the day palette back automatically when the sleep ends, so that I never have to toggle anything.
34. As a parent, I want text in night mode to stay readable, so that dimming doesn't make me squint.
35. As a parent, I want a way to force light or dark if the automatic choice is wrong for me, so that the app suits my habits. *(Depends on decision 5.)*

### Patterns and statistics

36. As a parent, I want the Statistics tab to show the last 7 days of sleep as columns, so that I can see whether nights are improving.
37. As a parent, I want today's column live and highlighted, so that I can compare today with earlier days.
38. As a parent, I want daily sleep totals and a 7-day average, so that I can talk to the paediatrician with numbers.
39. As a parent, I want feeds and diapers marked on each day's column, so that I can relate feeding to sleep.
40. As a new user with only a day or two of data, I want the chart to show what exists without invented bars, so that I trust what I see.

### Profile, language, and reliability

41. As a parent, I want the age line to keep showing months, days, and week of life, so that I can relate behaviour to age.
42. As a parent who hasn't set a birth date, I want a clear prompt to set it, so that age-based guidance can work.
43. As a Portuguese-speaking parent, I want every new label in natural pt-PT, so that the app feels native.
44. As an English-speaking parent, I want every new label in English, with L/R sides, so that switching language is complete.
45. As a parent, I want a one-tap log that failed to save to show the existing "could not save" notice and leave the log unchanged, so that I never think something was saved when it wasn't.
46. As a parent, I want my existing Daybook history to appear unchanged in the new design, so that the redesign costs me nothing.

### Accessibility

47. As a parent, I want tap targets of at least 44 px, so that I don't miss buttons in a hurry.
48. As a parent using a screen reader, I want the status card and tiles to have meaningful labels, so that I can log without seeing the screen.
49. As a parent who prefers reduced motion, I want animations to stay minimal, so that the app stays comfortable to use.

---

## Implementation Decisions

### Foundation

- **Start from `main`.** The local `feat/daybook` branch is stale. Its unique commits should be checked against `main` and the branch retired.
- **No breaking data change.** The storage key, the save format, and every entry type stay as they are. Everything new is derived from existing entries at render time.
- **Possible additive field:** only if decision 5 adds a manual light/dark override. It would be an optional appearance preference that defaults to automatic when missing, the same way a missing locale is read as Portuguese today. The save format version stays at 1.
- **Next.js version:** this repo runs a Next.js version with breaking changes. Font loading, metadata, and routing must follow the guides bundled with the installed `next` package, not older conventions.

### New pure modules (deep modules, unit tested in isolation)

Each takes entries, `now`, the baby profile, and the locale where needed, returns plain data, and has no React or storage access. Screens render what they return.

1. **Now-state:**
   - Returns one of awake, sleeping, or feeding.
   - Includes since when, the elapsed time, the active side when feeding, the time since the last feed, and the formatted labels.
   - Awake time runs from the end of the most recent completed sleep. With no sleep at all, it returns "unknown" and the card shows a neutral prompt instead of a number.
2. **Next breast side:** the opposite of the last run's side in the most recent completed breast session. It returns nothing when there is no feed history.
3. **Wake windows:**
   - Lists the awake gaps between consecutive sleeps for a day, and the current awake span.
   - Provides the typical range for the baby's age, ported from the legacy table and widened into a range (for example 2h–2h30 at 5 months).
   - It never produces a clock time.
4. **Journal sections:**
   - Groups the day's rows into Ontem à noite, Madrugada (00:00–05:59), Manhã (06:00–11:59), Tarde (12:00–18:59), and Noite (19:00–23:59).
   - Inserts wake-window rows between sleeps and keeps open sessions pinned first.
   - Sleeps that start between 19:00 and 06:59 are labelled Noite, otherwise Soneca. This matches the current sun/moon rule.
5. **Week model:**
   - Covers the last 7 local days, each with its sleep bars (split at midnight, as the timeline already does), feed and diaper marks, and a sleep total.
   - Provides an average over the days that have data.
   - It extends the existing timeline-day logic rather than duplicating it.
6. **Quick-log commands:** one-tap diaper (with condition), repeat last medicine (same name, amount, and unit, at `now`), start side, and start/stop sleep. Each is a thin wrapper over the existing log commands and goes through the existing commit-after-write path.
7. **Appearance:** decides between day and night from whether a sleep is open, plus the optional user override. It contains no other logic.

### Rendering

- **Dial:** a new circular way of drawing the existing day-strip data. The minutes-of-day maths is shared with the strip, so no new data is needed.
- **Status card, tiles, journal, and week chart:** new components that only render module output. They hold no time maths.
- **Live updates:** the existing one-second tick drives the live numbers. The journal and dial only need to change once a minute.

### Interaction changes

- **Tiles log directly.** This replaces the current rule that pressing a circle opens a logger and creates nothing. That spec line and its tests must be updated deliberately, not just broken.
- **Undo:** each one-tap log shows a toast ("Registado · Desfazer", about 5 seconds). Undo deletes the entry through the normal commit path. The toast library (`sonner`) is already installed.
- **Full forms stay reachable:**
  - From each tile (by tapping its body or title, while the action buttons log directly).
  - By tapping a journal row.
- **Inert chrome stays gone.** Search, bell, comment, download, group, attachments, and plus were already removed on `main` (PR #6) and must not come back. Desenvolvimento stays absent. Estatísticas is **added** as a real Statistics tab; it is not on screen today.

### Visual system

- **Scoped tokens:** colours stay scoped to the Daybook root, as today, so the legacy app is unaffected.
- **Day palette:** warm paper background, ink text, and kind colours re-tuned: lavender for sleep, rose for breastfeeding, terracotta for medicine, teal for diaper, and ochre for health.
- **Night palette:** deep warm grey with dimmed kind colours and no pure white.
- **Type:**
  - A serif display face for the date and the big numbers, with tabular numerals for timers.
  - The current sans-serif for body text.
  - Fonts load through the framework's font system.
- **Components:** existing shadcn primitives (buttons, dialogs, drawer) are reused and restyled through tokens.

### Copy and language

- **New catalog keys, in pt and en:**
  - State eyebrows (ACORDADO, A DORMIR, A MAMAR).
  - "desde as …", PRÓXIMO, and the part-of-day names.
  - Soneca and Noite, wake-window lines, and the typical-range text.
  - The undo toast, the Statistics labels, and the empty states.
- **The catalog completeness test must cover every new key.**

### Prediction rule

- The current spec forbids clock times and countdowns in predictions. The proposal keeps that: the gauge shows elapsed time against a typical range for the age, never "next nap at 18:55".
- The static "Previsões de sono" card is removed or replaced by the gauge (decision 2).

---

## Testing Decisions

- **What a good test is:** it calls a public function or interacts with a rendered screen and asserts what the parent would see or what ends up in the log. It does not assert internal state, class names (except where a class carries meaning, such as night mode), or call counts.
- **Unit tests (Vitest), one file per new module:**
  - **Now-state:** awake with and without history, sleeping, feeding on each side, paused feed, sleep crossing midnight.
  - **Next side:** no history, left last, right last, a session with both sides.
  - **Wake windows:** gaps between sleeps, open sleep, no birth date, the range at age boundaries.
  - **Journal sections:** each part-of-day boundary (05:59 vs 06:00, 18:59 vs 19:00), Ontem à noite, wake-window rows, pinned open sessions.
  - **Week model:** 7 days with gaps, a sleep crossing midnight split across two days, the average ignoring empty days, today live.
  - **Quick-log:** a diaper per condition, repeating medicine copies name, amount, and unit, nothing is created when there is no previous medicine, start side respects the one-open-session rule.
  - **Appearance:** open sleep gives night, no open sleep gives day, the override wins.
  - **Catalog:** every new key exists in both pt and en.
- **Screen tests (happy-dom, same style as the existing click tests):**
  - Tapping Molhada adds one diaper entry, and Desfazer removes it.
  - Tapping E starts a left run, and D then pauses left and starts right.
  - PRÓXIMO sits on the side opposite the last one used.
  - The status card shows A DORMIR with a live timer while a sleep is open.
  - Night mode applies while a sleep is open and clears after Acordou.
  - The journal shows a wake-window line between two sleeps.
  - The Statistics tab opens and shows 7 columns.
  - A failed save shows the save notice and leaves the entry count unchanged.
- **Regression tests to keep:** storage isolation from the legacy key, commit-after-write, corrupt-save recovery, the discard-or-save prompt, and the existing view and log tests.
- **Manual pass:** a 390×844 phone viewport in pt and en, awake, sleeping, and feeding, on a real phone over the local network, including a check in a dark room.
- **Gates:** lint, typecheck, and tests in CI, as configured on `main`.

---

## Out of Scope

- Accounts, cloud sync, sharing with a partner, or more than one child.
- Bottle and solid feeds. Legacy NapTap has them and Daybook does not. Adding them is a separate feature.
- Predictions with clock times, countdowns, or notifications.
- The Desenvolvimento tab, attachments, groups, search, export or download, and the bell.
- Migrating the legacy `naptap.v1` log into Daybook, or changing the legacy UI.
- E's time-of-day sky gradient as the everyday background. Only its night mode is in scope.
- Changing the storage key or making any breaking change to the save format.

---

## Further Notes

### Open decisions (your call before building)

1. **Home direction:** D as the base, or a different mix (for example B's vertical day view instead of the dial)?
2. **Wake-window gauge:** show elapsed time against the typical age range, or keep the home free of any guidance? Both respect the "no clock time" rule.
3. **One-tap logging with undo:** replace "tap opens the logger" for sleep, breast sides, diaper, and repeat-medicine?
4. **Night trigger:** only while a sleep runs (proposed), or also by time of day (for example 19:00–07:00)?
5. **Manual light/dark override in Conta:** yes or no? Yes means the optional appearance field described above.
6. **Statistics content:** F's 7-day columns (proposed), or C's compact 7-day rhythm strip?
7. **Part-of-day boundaries:** Madrugada < 06:00, Manhã < 12:00, Tarde < 19:00, Noite after that. Is that right for you?

### Risks

- **Accidental taps at night:** undo and clear PRÓXIMO marking reduce this. Keep destructive actions out of the tiles.
- **Sparse week chart for new users:** the mockups invented the earlier six days. The real chart needs a good empty state.
- **The gauge reading as medical advice:** the copy should say "típico" and avoid "should".
- **Serif font weight on slow phones:** subset the font and load only the weights used.

### Suggested delivery order

1. **Derivations:** the now-state, next side, wake windows, journal sections, week model, and appearance modules, with their tests. No UI changes.
2. **Visual system:** day and night tokens, fonts, and the restyled base components.
3. **New home:** the status card with the dial, the tiles (still opening forms), and the journal.
4. **One-tap logging and undo:** switch the tiles to direct logging and update the spec and tests.
5. **Night mode.**
6. **Statistics tab:** the week chart.

### How we'll know it worked

- Logging a diaper, a feed side, or a sleep start takes 1 tap instead of 2–3.
- The current state and time awake are visible without scrolling on a 390×844 screen.
- No entry is lost or silently unsaved. The existing save-failure path covers every new action.
- At night, the screen while the baby sleeps has no large bright areas.

### References

- **Start here:** `design/README.md` lists the HTML mockups and PRDs.
- **Interactive mockups:** `design/explore/index.html`, a single self-contained file to open in a browser. Use `?variant=B` to `F`, and `?state=awake|sleep|feed`. Round 1 (including A) is in `design/explore/round-1/index.html`.
- **Contact sheets:** `design/explore/overview.png` (round 2) and `design/explore/round-1/overview.png`.
- **Single screenshots:** `design/explore/shots/`. `design/explore/shoot.sh` regenerates them with Playwright's `chrome-headless-shell` (see `design/README.md`). Round 1 option B reuses these files.
- **Earlier design study on the remote branch `design/daybook-looks`:** "Same jobs, five looks", including Night book.
- **Daybook task list and verification history:** `.specs/features/daybook/tasks.md` in the repo.
