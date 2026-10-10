# Daybook current-code fixes

Sources:

- `docs/prd/daybook-as-built.md` — what the current app is, and the gaps in "Known quirks and gaps found while reading the code". This plan fixes those gaps on the current screens.
- `docs/prd/daybook-redesign.md` — the later migration. Not a source for this plan.

## Problem

The current Daybook screens disagree with the record they are supposed to keep. The medicine name field is labelled "Grupo" / "Group" and uses a folder icon, so a parent can think it is a category. A finished sleep shows a "Pausa" row that always reads 0, although a sleep has no pause. Every save stamps `seed: "isaac-2026-09-28"` even though opening the app does not load that sample day into the parent's log. Trash deletes an existing entry immediately, while Legacy NapTap asks first. Logging a sleep that already happened means start it, stop it, then edit both times. The time since the last sleep or feed is drawn at 10 px under the activity circles. Search, notifications, comments, download, groups, attachments, plus, Estatísticas, and Desenvolvimento are on screen and do nothing.

The as-built PRD records no support volume. The evidence is the behaviour named in that document's quirks section, checked against the current screens.

When this ships, those defects are gone and the current home, loggers, timeline, and storage rules are otherwise unchanged. The paper-board home, one-tap tiles, night mode, and the 7-day chart are not part of this work.

## Out of scope

| Excluded | Why |
| --- | --- |
| Paper-board home, dial, journal, wake-window gauge, night palette, 7-day statistics | That is the redesign migration. This plan stays on the current screens. |
| One-tap logging and undo toasts | The as-built rule is that a circle opens a logger and creates nothing. Changing that is the migration. |
| A delete confirmation that also offers undo | Legacy asks before delete. Undo is the redesign's toast. |
| Bottle feeds, solids, accounts, sync, a second child | The as-built PRD leaves these out. |
| Retiring the git branch `feat/daybook` | Not a change to the running app. |
| Renaming routes, the storage key, or the save version | Existing logs have to keep opening. |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Medicine name copy | Portuguese "Nome", English "Name". The folder icon is not on that field | The stored field is the medicine's name. "Grupo" is the placeholder group control's word | n |
| Sleep pause row | Removed from the sleep logger. The breast logger keeps its editable pause | A sleep entry has no pause. Breastfeeding pause is a real field | n |
| Sample seed | New saves omit `seed`. A file that still has `seed` still loads. `sampleState()` stays available to tests. Production builds do not load it into the parent's log. Development builds can load it from Account or `?sample` | The quirk is that real saves carry the sample id. Load already ignores the field | n |
| Delete | A confirm dialog, then the existing immediate delete. No undo | The quirk compares Daybook with Legacy, which asks first | n |
| Delete copy | pt "Remover este registo?", "Manter", "Remover". en "Remove this from the log?", "Keep", "Remove" | Same question Legacy asks, in both Daybook languages | n |
| Past sleep | On the idle sleep screen, next to Iniciar: Começou defaults to now, Terminou starts empty, Guardar writes one completed sleep | The gap is the missing form, not a new screen | n |
| Circle caption size | `text-sm` (14 px) on the caption under each activity circle. The nav stays at 10 px | The quirk names the circle captions, which are the "when did this last happen" line | n |
| Dead controls | Search, notifications, comment, download, group, attachments, and plus are not rendered. Estatísticas and Desenvolvimento leave the nav. Their catalog keys can stay | The quirk is that they confuse. Building Estatísticas is the migration | n |

**Open questions:** none - all resolved or logged above.

## Criteria

### S1: Medicine name label (P1)

**Acceptance Criteria**

1. WHEN the medicine logger is open in Portuguese, the name field's label SHALL be "Nome" and SHALL NOT be "Grupo".
2. WHEN the medicine logger is open in English, the name field's label SHALL be "Name" and SHALL NOT be "Group".
3. The medicine name field SHALL NOT render a folder icon.

**Independent test:** Render the medicine logger in pt and en and assert the label text and the absence of the folder icon.

### S2: Sleep pause row (P1)

**Acceptance Criteria**

4. WHEN a finished sleep is open in its logger, the screen SHALL NOT show "Pausa" or "Pause".
5. WHILE a breast session is open and no side is running, the breast logger SHALL show an editable pause row labelled "Pausa" in Portuguese or "Pause" in English.

**Independent test:** Render a finished sleep and a paused breast session and assert which screen shows the pause row.

### S3: Sample seed (P1)

**Acceptance Criteria**

6. WHEN `saveDaybook` writes a state, the saved JSON SHALL NOT contain the property `seed` and SHALL NOT contain `isaac-2026-09-28`.
7. WHEN a stored document has `version` 1, `seed` `isaac-2026-09-28`, and one valid sleep, `loadDaybook` SHALL return that sleep and `recovered` false.
8. WHEN the Daybook key is missing, `loadDaybook` SHALL return an empty `entries` list and a baby name of `""`.

**Independent test:** Save an empty state and parse the JSON. Load a document that still has the seed and one sleep.

### S4: Delete confirmation (P1)

**Acceptance Criteria**

9. WHEN the parent taps trash on an existing sleep, that sleep SHALL remain, and the screen SHALL show "Remover este registo?" in Portuguese or "Remove this from the log?" in English, plus "Manter" or "Keep" and "Remover" or "Remove".
10. WHEN the parent chooses Manter or Keep, the sleep SHALL remain and the logger SHALL stay open.
11. WHEN the parent chooses Remover or Remove and the write succeeds, the sleep SHALL be absent and the logger SHALL close.
12. IF the write returns false after Remover or Remove, THEN the sleep SHALL remain and the screen SHALL show "Não foi possível guardar neste telemóvel." or "Could not save on this phone."
13. WHEN the parent taps trash on a new medicine form that has not been saved, the logger SHALL close, the entry count SHALL be unchanged, and the confirm dialog SHALL NOT appear.

**Independent test:** Click trash, then Keep, then trash again and Remove, on a rendered sleep. Repeat Remove with a save function that returns false. Trash a new medicine form.

### S5: Past sleep (P1)

**Acceptance Criteria**

14. WHEN no sleep is open, the idle sleep screen SHALL show "Iniciar" or "Start", a start field labelled "Começou" or "Started", an end field labelled "Terminou" or "Ended", and "Guardar" or "Save".
15. WHEN the parent sets the start to 2026-09-28 10:00 local, the end to 2026-09-28 11:00 local, and taps Guardar, the log SHALL contain one sleep with those two times and a non-null end, and the logger SHALL close.
16. IF the end is before the start, THEN Guardar SHALL NOT add a sleep and the idle screen SHALL stay open.
17. IF the start or the end is after the current time, THEN Guardar SHALL NOT add a sleep and the idle screen SHALL stay open.
18. WHEN a sleep is already open, the sleep logger SHALL show that open sleep and SHALL NOT add a second sleep from Guardar on the idle form.

**Independent test:** Render the idle sleep screen, save a 10:00–11:00 sleep, then try an end-before-start and a future end. Open the logger while a sleep is already running.

### S6: Circle captions (P2)

**Acceptance Criteria**

19. The caption under each home activity circle SHALL include the class `text-sm` and SHALL NOT include the class `text-[10px]`.

**Independent test:** Render the home with one completed sleep and assert the class on the caption that shows the time since that sleep.

### S7: Controls that do nothing (P2)

**Acceptance Criteria**

20. The home SHALL NOT render a control with aria-label "Search" or "Notifications".
21. The home entry rows SHALL NOT render a comment icon or a download icon.
22. The sleep logger, the breast logger, and the medicine logger SHALL NOT render the group row, the attachments row, or the plus control.
23. The timeline SHALL NOT render a control with aria-label "Download".
24. The nav SHALL show "Início", "Linha de tempo", and "Conta" in Portuguese, and "Home", "Timeline", and "Account" in English, and SHALL NOT show "Estatísticas", "Statistics", "Desenvolvimento", or "Development".
25. WHEN the parent taps the sleep circle, the sleep logger SHALL open and the number of sleep entries SHALL stay the same until Iniciar or Guardar.
26. The home SHALL still show "A hora da soneca segue a idade do bebé." in Portuguese.

**Independent test:** Render the home, a sleep logger, and the timeline, and assert the absent controls, the three nav labels, that the sleep circle does not create an entry, and that the prediction sentence is still there.

## Traceability

| ID | Slice | Criteria | Status |
| --- | --- | --- | --- |
| FIX-01 | S1 | 1, 2, 3 | Pending |
| FIX-02 | S2 | 4, 5 | Pending |
| FIX-03 | S3 | 6, 7, 8 | Pending |
| FIX-04 | S4 | 9, 10, 11, 12, 13 | Pending |
| FIX-05 | S5 | 14, 15, 16, 17, 18 | Pending |
| FIX-06 | S6 | 19 | Pending |
| FIX-07 | S7 | 20, 21, 22, 23, 24, 25, 26 | Pending |

## Observable

| Surface | Decision | Landing |
| --- | --- | --- |
| screen Home | empty state | existing - no circle caption when that activity has no entries, as built |
| screen Home | loading state | existing - the shell renders an empty main until the store is ready |
| screen Home | error state | AC 12 |
| screen Home | unauthorised | n/a - there is no account |
| screen Home | ordering | existing - circles stay in the order sleep, breast, medicine, diaper, health |
| screen Home | density | AC 19 |
| screen Home | destructive action confirms | AC 9, AC 10, AC 11 |
| screen Sleep logger | empty idle state | AC 14 |
| screen Sleep logger | error, invalid times | AC 16, AC 17 |
| screen Sleep logger | loading | n/a - the logger opens only after the store is ready |
| screen Sleep logger | unauthorised | n/a - there is no account |
| screen Sleep logger | pause row | AC 4 |
| screen Breast logger | pause row | AC 5 |
| screen Medicine logger | name label | AC 1, AC 2, AC 3 |
| screen Medicine logger | trash on a new form | AC 13 |
| screen Timeline | download control | AC 23 |
| screen Nav | dead tabs | AC 24 |
| copy catalog | new strings in pt and en | AC 1, AC 2, AC 9, AC 14 |

## Flow

The current loggers, `commit.ts` (exists), and `storage.ts` (exists) stay the only write path. `log.ts` (exists) keeps the one-open-sleep rule. `i18n.ts` (exists) gains the new labels. No second store.

1. The medicine name row in the instant logger reads "Nome" / "Name" from `i18n.ts` (exists) and does not use the group label (AC 1–3).
2. The finished-sleep branch of the sleep logger omits the pause row. The breast logger still edits pause through `pauseDurationMs` and `saveTimed` in `log.ts` (exists) (AC 4–5).
3. `saveDaybook` in `storage.ts` (exists) writes `version`, `locale`, `baby`, and `entries`. `loadDaybook` in `storage.ts` (exists) keeps ignoring `seed` (AC 6–8).
4. Trash on an existing entry opens the confirm dialog. Remover calls `deleteEntry` in `log.ts` (exists) through `commit.ts` (exists). A failed write leaves the entry and raises the existing save notice (AC 9–13).
5. Guardar on the idle sleep screen calls `log.ts` (exists) to insert one completed sleep, then `commit.ts` (exists). Invalid times return the same state, so nothing is written (AC 14–18).
6. The circle caption in `home-screen.tsx` (exists) uses the text-sm class (AC 19).
7. The home, the loggers, the timeline, and the nav in `shell.tsx` (exists) do not render the inert controls (AC 20–26).
8. out: the same `/` screen, the same `naptap.daybook.v1` key, and a log that matches what `storage.ts` (exists) saved.

## Relations

None - no stored-data shape change. New saves omit `seed`. Documents that already have `seed` still load, because load never required that field.

## Surface

None - nothing consumed outside. `/` and `/legacy` stay. The save version stays 1.

## Landing

None - nothing here is one-way. Omitting `seed` reverses by writing the field again, and nothing reads it. The confirm dialog, the past-sleep fields, the caption class, and the removed controls reverse by restoring the current components.

## Impact

| Front | What changes |
| --- | --- |
| domain | existing term: the medicine name field. The stored field stays `name`. The label changes from `card.group` ("Grupo" / "Group") to a name label. Caller today: the medicine branch of `instant-screen.tsx` |
| domain | existing term: sleep pause. The sleep logger shows a "Pausa" row of 0. That row goes away. Breast pause is unchanged. Caller today: `sleep-screen.tsx` |
| domain | existing term: trash. `deleteEntry` still removes the entry, and only after Remover. Callers today: `sleep-screen.tsx`, `breast-screen.tsx`, `instant-screen.tsx`, and `screens-click.test.tsx`, which click trash and expect an immediate delete |
| domain | existing term: Estatísticas and Desenvolvimento. `shell.tsx` renders both with `data-inert="true"`, and `screens.test.tsx` asserts that. They leave the nav. The catalog keys stay |
| stored data | nothing to migrate. New writes omit `seed`. Existing documents that contain `isaac-2026-09-28` still load. `naptap.v1` is still never written |
