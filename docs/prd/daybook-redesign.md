# PRD: Daybook redesign (Sky home, Day journal)

| | |
| --- | --- |
| **Status** | Direction locked 11 October 2026 |
| **Product truth** | `PRODUCT.md` |
| **As built** | `docs/prd/daybook-as-built.md` and `GLOSSARY.md` |
| **Mocks** | Removed on 25 October 2026 (in git history): `design/explore/index.html?variant=E` (Início) and `?variant=B` (Dia layout) |
| **Start from** | Current `main` |

`GLOSSARY.md` still names the screens that ship today (Home, Timeline, Account). It changes when those screens change. This PRD is the plan. `PRODUCT.md` wins if a user, constraint, or principle here drifts from it.

---

## TL;DR

Daybook already stores the right care on this phone. The parent still has to piece together "what is happening now?" from small labels, and a wet diaper still takes a full logger.

The redesign is two layouts on one Sky system.

- **Início** answers what is happening now and what to do next: sun path, live state, wake-window hint, quick actions.
- **Dia** answers what this day looked like: week strip, totals, a vertical 24-hour journal, now line, wake gaps.
- **Linha de tempo** stays the multi-day screen.
- **Estatísticas** comes after Dia: a 7-day sleep chart on the same system.
- **Conta** stays language, baby details, and the development-only sample control.

By default the sky follows the local clock; an open sleep does not change it. Conta on `/sky` can pin one sky instead. The redesign is a new Next.js page at `/sky`. `/` stays the current Daybook until a later cutover. The first code is a pure day-journal layout module and its tests. The first new screen is Dia on `/sky`, and its taps open the loggers that already exist. One-tap logging comes after Início and Dia are on screen.

---

## Problem

I'm the parent of one baby, logging on this phone with one hand, at any hour. When I open Daybook I want to check the day and record the next thing. Today I read small captions, open a full-screen form for a wet diaper, and get the same bright screen at 3am as at noon. I can page one day at a time on Home. I cannot see the day as a clock, and I cannot see whether this week's sleep is changing. There is no Statistics tab (it was removed, not left as a dead button).

---

## Solution

### Início

Sky background for the time of day. Glass for the working surfaces. Reference: `?variant=E`.

1. Header: baby's name, age line ("5 meses e 6 dias · semana 23"), avatar. The avatar still opens the baby dialog.
2. Sun path for **today**: sleeps along the arc, feed and diaper ticks, a now marker. Custom instant types are ticks. Custom timers are short spans on the same path. The path stays on today when Dia is showing another day.
3. Live state in large numbers: acordado, a dormir, or a mamar with the side. Plus when it started ("desde as 16:00"). With no completed sleep, the state is neutral and shows no elapsed number.
4. Wake-window hint while the baby is awake and a birth date is set. It compares time awake with a typical band for that age. Copy says "típico". It never says "should", never names a clock time, and never counts down. No birth date: the existing prompt to set one, and no band. While a sleep or a feed is the live state, the hint yields to that state. The band below is the working rule until you replace the ranges.
5. The main action for the live state (Dormir, Acordou, or Terminar) and quick actions for sleep, breast (next side marked próximo), diaper, medicine, and health. Custom types stay reachable, including **Novo**. In the first Início slice every action opens the existing logger. One-tap comes later.
6. A short recent list and **Ver o dia todo**, which opens Dia on today.

The static "Previsões de sono" card leaves Início. The hint replaces it.

### Dia

B's day journal structure on the Sky system. The paper background from variant B is not used. The dense canvas sits on a glass or solid panel so the hour grid stays readable. Reference for layout: `?variant=B`.

1. Header: date ("domingo, 11 out."), a Hoje mark when the selected day is today, name, age line, avatar.
2. Week strip: seven days ending on the selected day. The selected day is marked. Each day can show a short bar for its sleep total.
3. Totals for the selected day: sleep duration and count, feed count and duration, diaper count.
4. Vertical day, positions in minutes from local midnight:
   - Sleep blocks labelled Soneca or Noite.
   - Awake gaps between sleeps. A gap under 40 minutes is omitted. The gap that runs up to now, on today, reads "acordado há …".
   - Rows for feeds, diapers, medicine, health, and custom entries, with a pin on the axis.
   - A now line only when the selected day is today.
5. **+** opens logging. In the first Dia slice it opens the existing loggers. The one-tap sheet comes later.
6. Tapping a block or row opens the existing editor.

Soneca and Noite follow the rule already on Home: a sleep that starts from 07:00 through 18:59 is Soneca; any other start hour is Noite.

A sleep that crosses midnight is clipped to the selected day. The other part belongs to the neighbouring day. Breastfeeding stays on the session's start day, matching the day strip. Custom timers that span midnight appear on each day they touch, matching the strip.

### Tabs

On `/sky` the bar has three tabs, as in mock E: **Hoje**, **Dia**, **Conta**. The bar is hidden while a logger is open. Inside Dia a segmented control (**Dia**, **Semana**, **Estatísticas**) reaches the other two screens, so the bar stays short enough for one line per label at 360 px.

The multi-day screen (Linha de tempo, shown as **Semana** inside Dia) keeps its job: many days, one filter, a pinned day. Dia does not replace it.

Desenvolvimento, search, the bell, comment, download, group, attachments, and plus stay absent. B's week journal is not in this release; Semana here is the multi-day timeline.

### Night

The sky follows the local clock: dawn from 06:00, day from 09:00, dusk from 17:00, night from 21:00 to 05:59. Night uses the dim sky. An open sleep does not change the sky. Conta on `/sky` has a Céu choice: Pela hora do dia (default), Amanhecer, Dia, Entardecer, Noite. A pinned sky ignores the clock. The choice is saved as `skyTheme` in `naptap.daybook.v1`; a missing or unknown value loads as automatic. Conta on `/` does not show it.

### Statistics, after Dia

Seven local days as columns. Today's column is live and wider. Sleep splits at midnight the way the timeline already does. Feeds and diapers mark the columns. Each day has a sleep total. The average uses days that have data. Empty days are empty, not invented bars. The chart uses Sky, not the white indigo mock as a second skin.

### One-tap, after both screens exist

These actions write through the existing commit path and show "Registado · Desfazer" for about five seconds. Undo deletes that entry through the same path.

- Start or stop sleep.
- Start the left or right breast; the other side pauses the current side and starts.
- End a breast session.
- Diaper: wet, dirty, or both, at now.
- Repeat the last medicine: the circle opens a panel with the last dose (same name, amount, and unit); **Registar** writes it at now, once. **Outra dose** opens the form. No previous medicine means no panel and the form opens instead.

Health opens the form, because it needs a title. Custom types open their loggers, because they need the type's fields. A secondary tap on a built-in quick action still opens the full form for notes, time, and unusual doses.

### Route

The redesign is its own App Router page. It does not replace the current home while it is being built.

| URL | What it is |
| --- | --- |
| `/` | Current Daybook. `src/app/(home)/page.tsx`. Unchanged by the first slices. |
| `/legacy` | Legacy NapTap. Unchanged. |
| `/daybook` | Keeps redirecting to `/`. |
| `/sky` | The new page. `src/app/sky/page.tsx`. Hoje, Dia (with Semana and Estatísticas inside it), and Conta live here. |

`/sky` and `/` read and write the same `naptap.daybook.v1` log. A save on one page is the log on the other. Sky colours stay on the `/sky` root, so `/` and `/legacy` keep their current look. Opening `/` does not link to `/sky`. The parent reaches the new page by its URL until a later cutover makes `/sky` the home.

### Unchanged

The storage key, the save format, entry types, the one-open-sleep and one-open-breast rules, one open custom timer per event type, delete confirmation, discard-or-save, the legacy key, language switching, the full-screen editors, and the page at `/`.

---

## User stories

### Now

1. As a parent, I want Início to show in large numbers whether the baby is awake, asleep, or feeding, so that I know the situation at a glance.
2. As a parent, I want time awake to tick from the end of the last sleep, so that I can tell how long this wake has lasted.
3. As a parent, I want time asleep to tick while a sleep is running, so that I know how long the nap has lasted.
4. As a parent, I want the feeding side and its duration while a breast session runs, so that I can switch at the right moment.
5. As a parent, I want to see when the current state began, so that I can tell another carer.
6. As a parent, I want to see how long ago the last feed was, without opening a logger, so that I can judge hunger.
7. As a parent, I want a sun path of today's sleeps, feeds, and diapers, so that the shape of today is one picture.
8. As a parent, I want a now marker on that path, so that I can tell where we are in the day.
9. As a parent, I want the main action for the current state on Início, so that the next step is one tap away once one-tap ships, and one logger away before that.
10. As a parent, I want time awake compared with the typical band for my baby's age, with no clock time, so that I get guidance without a false schedule.

### Logging

11. As a parent, I want to start a sleep from Início, so that I can log it while settling the baby.
12. As a parent, I want to end a running sleep from Início, so that I log the wake-up when it happens.
13. As a parent, I want to start the left or right breast from Início, so that I don't hold a form while holding the baby.
14. As a parent, I want the next breast side marked próximo, from the last side used, so that I can alternate without remembering.
15. As a parent, I want to log a wet, dirty, or both diaper from Início, so that a change is quick to record.
16. As a parent, I want to repeat the last medicine dose from Início, so that a daily vitamin is a tap and a confirmation.
17. As a parent, I want Desfazer after every one-tap log, so that a mis-tap is reversible.
18. As a parent, I want the full form from each built-in action, so that I can add a note, change the time, or log an unusual dose.
19. As a parent, I want health and custom types to open their forms, so that I don't create empty records.
20. As a parent, I want the actions within thumb reach, so that one hand is enough.

### Breastfeeding

21. As a parent, I want to pause and resume a side from Início once one-tap ships, so that a short break doesn't create a new session.
22. As a parent, I want switching sides to pause the current side and start the other, so that the times per side stay correct.
23. As a parent, I want to end a feed from Início, so that I don't need the full logger for that.
24. As a parent, I want a finished feed to show the time on each side, so that I can see how the feed went.

### Dia

25. As a parent, I want a Dia tab with a vertical 24-hour timeline, so that I can scan one day by the clock.
26. As a parent, I want sleep blocks and the awake gaps between them, so that I can see long wakes.
27. As a parent, I want feeds, diapers, medicine, health, and custom entries as rows beside the clock, so that I can see what happened at each hour.
28. As a parent, I want a now line when the selected day is today, so that I can tell what is still ahead.
29. As a parent, I want naps and night sleep labelled Soneca and Noite, so that I can tell them apart.
30. As a parent, I want to tap a block or row to edit or delete it, so that I can fix mistakes.
31. As a parent, I want the week strip to open another day, so that yesterday is one tap away.
32. As a parent, I want Ver o dia todo on Início to open Dia on today.

### Night

33. As a parent checking a sleeping baby, I want the sky to stay on the clock, so that a daytime nap does not turn the screen to night.
34. As a parent, I want starting or ending a sleep to leave the sky as it is, so that I don't toggle anything. A sky I pinned in Conta stays pinned.
35. As a parent, I want text in the night sky to stay readable, so that dimming doesn't hide the state.

### Statistics

36. As a parent, I want the last 7 days of sleep as columns, so that I can see whether nights are changing.
37. As a parent, I want today's column live and highlighted, so that I can compare it with earlier days.
38. As a parent, I want daily sleep totals and a 7-day average over days that have data, so that I can talk about the week with numbers.
39. As a parent, I want feeds and diapers marked on each column, so that I can relate them to sleep.
40. As a parent with only a day or two of data, I want empty days to stay empty, so that I trust the chart.

### Kept from today

41. As a parent, I want the age line in months, days, and week of life.
42. As a parent who hasn't set a birth date, I want a clear prompt to set it.
43. As a Portuguese-speaking parent, I want every new label in pt-PT.
44. As an English-speaking parent, I want every new label in English, with L/R sides.
45. As a parent, I want a failed save to show the existing notice and leave the log unchanged.
46. As a parent, I want my existing Daybook history to appear in the new screens.
47. As a parent, I want custom event types, Novo, and their confirmations to keep working.
48. As a parent, I want Linha de tempo for many days at once, with its filter, after Dia exists.

### Use

49. As a parent, I want tap targets of at least 44 px.
50. As a parent using a screen reader, I want the live state, the hint, the path, and the actions to have names.
51. As a parent who prefers reduced motion, I want animation kept to state changes.

---

## Implementation

### Foundation

- Build on current `main`.
- Ship the new screens as `src/app/sky/page.tsx`. Leave `src/app/(home)/page.tsx` in place. Follow the Next.js guides bundled with the installed `next` package for that page, its layout, and its metadata.
- No breaking save change. New screens derive their view from entries at render time. The save version stays 1. There is no appearance field. `/sky` uses the existing Daybook store and `naptap.daybook.v1`.
- Fonts, metadata, and routing follow the Next.js guides bundled with the installed `next` package.
- Colours for the new page stay scoped to the `/sky` root so `/` and `/legacy` are unchanged.

### Modules

Each function takes entries, `now`, the baby profile, and the locale where needed. It returns plain data. It does not touch React or storage. Screens render what it returns.

1. **Day journal layout** (first code). One local calendar day becomes sleep blocks, awake gaps, event rows, day totals, the week strip's seven sleep totals, and the now marker. Positions are minutes from local midnight. The screen maps minutes to pixels. Now exists only for today. Gaps under 40 minutes are omitted. Labels follow Soneca / Noite as above. Clipping matches the day-strip rules for sleep, breast, and custom timers.
2. **Now-state.** Awake, sleeping, or feeding, with since-when, elapsed time, active side, time since the last feed, and labels. Awake runs from the end of the most recent completed sleep. No completed sleep yields a neutral state.
3. **Next breast side.** The opposite of the last run in the most recent completed breast session. Nothing when there is no feed history.
4. **Wake-window hint.** Elapsed awake time, and a band whose center is `wakeWindowMs` in `src/lib/clock.ts` (legacy). The working band is that duration minus 15 minutes through that duration plus 15 minutes. At 5 months the table is 2 hours, so the band is 1h45–2h15. No birth date yields no band. The function never returns a clock time. These ranges are temporary. Replace them when the parent supplies the real ones. Do not treat the ±15 minute width as a settled product fact.
5. **Week model** (with Statistics). The last 7 local days, sleep bars split at midnight, feed and diaper marks, sleep totals, and an average over days that have data.
6. **Quick-log** (with one-tap). Thin wrappers over the existing log commands, through commit-after-write.
7. **Appearance.** A pinned theme wins. On automatic the sky is dawn, day, dusk, or night by the local clock. An open sleep does not change it.

### Rendering and type

- The sun path uses the same minute-of-day data as the day journal.
- Início, Dia, and the week chart hold no time maths of their own.
- One Sky token set for every new screen: time-of-day background, glass, a dim sky for the night phase, kind colours that stay distinct (sleep, breast, medicine, diaper, health, and custom).
- A serif face for the Dia date and the large live numbers, with tabular numerals on timers. The current sans for rows, labels, and buttons. Load faces through the framework font system.
- Reuse the existing shadcn dialogs and buttons, restyled with these tokens.
- New catalog keys exist in pt and en before the screen that uses them ships.

### Interaction phases

1. Dia and the first Sky Início open the existing loggers and create nothing until Iniciar or Guardar.
2. One-tap then replaces that rule for the actions listed above. Update the as-built spec and its tests in that change.

---

## Tests

A good test calls a public function or uses a rendered screen, and asserts what the parent would see or what the log contains.

Unit tests, one file per new module:

- Day journal: Soneca vs Noite, a gap, a gap under 40 minutes omitted, an event row including a custom entry, a sleep clipped at midnight, breast on the start day only, now on today and absent on another day, day totals.
- Now-state: awake with and without history, sleeping, feeding on each side, a paused feed, a sleep crossing midnight.
- Next side: no history, left last, right last, a session with both sides.
- Wake-window hint: the working 5-month band is 1h45–2h15, the working under-1-month band is 30–60 minutes, no birth date, no clock time in the result. Update these cases when the ranges change.
- Week model: 7 days with gaps, a sleep split at midnight, the average ignoring empty days, today live.
- Quick-log: a diaper per condition, repeat medicine (after the confirm panel) copies name, amount, and unit, writes once, nothing is created when there is no previous medicine, one open session still holds.
- Appearance: each clock boundary (06:00, 09:00, 17:00, 21:00) picks its sky, and an open sleep changes nothing.
- Catalog: every new key in pt and en.

Screen tests, same style as the current click tests:

- Dia shows an awake gap between two sleeps.
- A row opens the existing editor.
- The week strip changes the selected day.
- Início shows the live state and the typical band while awake.
- An open sleep during the day stays on the day sky, and stopping it does not switch the sky. Night is the clock's night (21:00–05:59) or a pinned Noite.
- After one-tap ships: Molhada adds one diaper and Desfazer removes it; E starts a left run and D pauses left and starts right; próximo sits on the side opposite the last one used.
- A failed save shows the notice and leaves the entry count unchanged.
- Custom types still open their loggers, and Linha de tempo still filters.

Keep the current storage, commit, corrupt-save, and discard tests.

Manual pass: 390×844, pt and en, awake, sleeping, and feeding. At a night hour with a sleep open, the sky is the clock's night and the text stays readable. A daytime sleep stays on the day sky.

Gates: lint, typecheck, and tests in CI.

---

## Delivery

1. Day journal layout module and tests. No UI.
2. The `/sky` page, with the Dia tab on Sky. The sky follows the clock, including while a sleep is open. Taps open existing loggers. Timeline stays. `/` still opens the current Daybook.
3. Sky Início: sun path, live state, wake-window hint, quick actions that open loggers, Ver o dia todo.
4. One-tap and undo. Update the as-built rule in the same change.
5. Statistics tab.

---

## Out of scope

- A second baby, a second parent, accounts, sync, sharing.
- Bottle and solid feeds as new built-ins. A parent can still add a custom type.
- Clock times, countdowns, or notifications in any prediction.
- Desenvolvimento, search, the bell, and the other chrome PR #6 removed.
- B's week journal (a Semana journal view). The multi-day timeline is reachable as Semana inside Dia.
- The paper-board home, and a paper Dia next to a Sky Início.
- Removing Linha de tempo.
- A manual light/dark control, or an appearance field in the save.
- Migrating `naptap.v1` into Daybook, or changing the legacy UI.
- Changing the storage key or breaking the save format.
- Replacing `/` with the new screens before Dia, Início, and one-tap exist on `/sky`.

---

## Risks

- A mis-tap in the dark. Undo, and a clear próximo mark, are the mitigation. Destructive actions stay out of the one-tap set.
- Five tabs did not fit (Linha de tempo wrapped). `/sky` ships three tabs and moves the week list and statistics into Dia.
- The hint read as medical advice. Copy says "típico".
- A sparse week for a new log. Empty columns stay empty.
- The hour grid lost on a photographic sky. The canvas has its own panel.

---

## How we'll know it worked

- The parent can check today and record the next built-in care action from Início.
- After one-tap ships, a diaper, a feed side, or a sleep start is one tap, with Desfazer.
- The live state is visible without scrolling on a 390×844 screen.
- No entry is lost on a failed save.
- A daytime open sleep keeps the clock's day sky. The night sky (21:00–05:59, or a pinned Noite) has no large bright areas, and its text stays readable.
- Linha de tempo and custom types still do their current jobs.

---

## References

- `PRODUCT.md`
- `docs/prd/daybook-as-built.md`, `GLOSSARY.md`
- `design/README.md` and `design/explore/index.html`, removed from the repo on 25 October 2026 (in git history)
