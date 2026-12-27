# Unslop UI review: Hoje, Dia, the sleep and feed loggers, and the sheets

A one-off copy review made with the [unslop-ui](https://github.com/felipebasurto/unslop-ui) skill (`.agents/skills/unslop-ui/`), with the pstack unslop writing rules it loads. It ran without `--surface`, so it checked copy, decoration and charts (U1 to U16), not gradients, spacing, weights or motion. It is a report: no UI, token, `DESIGN.md` or `/design` change was made. The proposed cuts below are for the owner to accept or refuse.

- **Date:** 2026-11-19, on `main` at `334908b` (after #204).
- **Looked at:** `scripts/count_tells.py` on each folder, then every visible string and decorative element of the screens in scope, read in the source and in `pnpm run screenshots` (390×844, 18:30 in Europe/Lisbon, the sample day): `*-today.png`, `*-today-sleep-panel.png`, `*-day.png`, `*-edit-entry.png`, and the `/design` cards for the panel, dock, confirm and discard sheets.
- **Scope:** Hoje (`src/naptap/today/`), Dia's Diário (`src/naptap/day/`), the sleep and feed logger pages (`src/naptap/logger/`: `sleep-form.tsx`, `new-sleep-form.tsx`, `breast-form.tsx`, `new-breast-form.tsx`, `edit-frame.tsx`, `timer-labels.ts`, and the rows and dock they use), and the sheets (`ui/confirm-sheet.tsx`, `ui/discard-question.tsx`, `ui/picker-sheet.tsx`, the confirms in `logger/edit-frame.tsx`, `account/baby-sheet.tsx`). Rotina, Conta, the cloud copy and the assistant inbox are out of scope.
- **Paths:** a source path below that starts with neither `src/` nor `docs/` is under `src/naptap/`. Every string lives in `i18n.ts` unless the finding says otherwise; a key is given as `i18n.ts` `key`.
- **Relation to the craft review:** the craft review in #200 (fixed in #201 to #204; the file is in git history) covered states and layout on the same screens. This review does not repeat its findings. Where a finding here touches one of them, it says so in [Overlaps with the craft review](#overlaps-with-the-craft-review).

**Verdict: light.** The counter finds 8 candidates in scope and all are legitimate. Reading finds no eyebrows, slogans, decorative badges, leaked design notes, chart clutter or em dashes. What is left is a few places where Hoje says one fact twice, two logger subtitles that use two labels and a colon for the same slot, and one sentence that narrates a dock the parent can see.

## Counts

The counter is a regex heuristic: its numbers are the U1, U2 and U6 cells marked *(counter)*. The other rows are counted by reading. Nothing was edited, so there is no After count: **Cut** is what this review proposes, **Kept** is what stays on purpose, **Task** is what needs the owner.

| Rule | Found | Cut | Kept | Task |
|---|---|---|---|---|
| U1 eyebrow | 2 *(counter)* | 0 | 2 | |
| U2 decorative numbering | 4 *(counter)* | 0 | 4 | |
| U4 botsplaining | 3 | 2 | 1 | |
| U6 status string | 2 *(counter)* + 3 | 2 | 2 | 1 |
| U7 labelling everything | 2 | 0 | 2 | |
| U10 status dot | 1 | 0 | 1 | |
| U11 decorative icon | 2 | 0 | 2 | |
| U14 saying it twice | 4 | 4 | 0 | |
| unslop 11 one name per thing | 2 | 2 | 0 | |
| unslop 14 colon as connector | 2 | 2 | 0 | |
| Voice (`PRODUCT.md`: plain pt-PT) | 1 | | | 1 |
| U3, U5, U8, U9, U12, U13, U15, U16, unslop 13 | 0 | | | |

Notes on the counter's hits:

- **U1:** `today/today.css:293` (Hoje's state word) and `day/day.css:395` (the HOJE pill on Dia). A third hit, `ui/ui.css:882` (Conta's group headings), is out of scope.
- **U2:** `day/day-screen.test.tsx:875` twice (a test), `day/journal-track.tsx:73` (the track's hour labels) and `logger/drum.tsx:17` (the wheel's two-digit numbers).
- **U6:** `i18n.ts` `action.medicineAgain`, once per locale. The same row counts the reading hits `action.repeatNamed`, the age line, the recent row title and the medicine panel line.
- **unslop 11 and 14** count the same two subtitle strings from two sides (cut 4 below); they are one change.
- **U14 and U6** share the two repeat buttons (cut 3 below); they are one change.

## Proposed cuts

Each cut gives the pt-PT before and after, its rule, and where it lives. The English string follows the same change. A cut that removes a key removes it from `MessageKey`, `PT` and `EN` together.

### 1. The sleep panel repeats the state card while asleep (U14)

While a sleep runs, the arc says **A DORMIR 1h 20min / desde as 14:00**, and the sleep panel right under the circles opens with the same two facts.

- Before: `A dormir desde 14:00   1h 20min` (panel line) over **Acordou**
- After: **Acordou** alone, with **Mais detalhes** under it
- Where: `today/sleep-panel.tsx` (the `asleep && runningSleep` branch), `i18n.ts` `panel.asleepSince`. With the line gone, `panel.asleepSince` has no other user and goes.
- This is the asleep twin of craft finding 13, which removed the awake line (`panel.lastSleep`) in #204. The `/design` panel card ("Sono, asleep") changes with it.

### 2. The breast panel repeats the state card's last feed (U14)

While awake or asleep, the arc's meta line says **última amamentação há 33min**. Opening the feed panel adds **Última amamentação · D   há 33min** under it. The side is not lost by the cut: the next side's button already says **próximo lado**, and the next side is chosen from the last one.

- Before: `Última amamentação · D   há 33min` over **Esquerdo** / **Direito próximo lado**
- After: **Esquerdo** / **Direito próximo lado**
- Where: `today/breast-panel.tsx` (the `lastFeed` paragraph), `i18n.ts` `panel.lastFeed`; `lastFeed` comes from `lastRunLabel` in `domain/view.ts`.
- Owner's call: while a feed runs, the card hides its last-feed line (`showLastFeed` in `today/current-state.tsx`) and the panel line then shows the feed before the running one. If that is wanted, keep the line only while feeding instead of cutting it.

### 3. The repeat buttons repeat the line above them (U14, U6)

The medicine, health and custom instant panels open with a line naming what was logged last, then a primary button that names it again after a "·".

- Before: `Vitamina D · 2 gotas   há 4h 10min` over **Registar de novo · Vitamina D, 2 gotas**
- After: `Vitamina D · 2 gotas   há 4h 10min` over **Registar de novo**
- Before: `Consulta   há 33d 7h` over **Registar de novo · Consulta**
- After: `Consulta   há 33d 7h` over **Registar de novo**
- Where: `i18n.ts` `action.medicineAgain` and `action.repeatNamed`; `today/instant-panels.tsx` (medicine and health panels) and `today/custom-panel.tsx` (custom instant). The two keys become one string, so `action.medicineAgain` can go and `action.repeatNamed` becomes a plain "Registar de novo" without `fill()`.
- Accessibility: the line above is in the same panel and is read first. If the owner wants the button to stand alone for a screen reader, keep the full text as its `aria-label`.

### 4. The logger subtitles use two labels and a colon for one slot (unslop 11, unslop 14)

A finished sleep's subtitle says when it ended; a finished feed's says when it started. Both join label and value with a colon, and both repeat a row two lines below (**Começou** or **Terminou** with the clock time).

- Before (sleep): `Terminou: há 2h 4min`
- Before (feed): `Começou: há 39min`
- After (both): `Terminou há 34min`
- Where: `runningSubtitle` in `logger/timer-labels.ts` (sleep) and the inline `subtitle` in `logger/breast-form.tsx:59-61` (feed), both built from `i18n.ts` `card.ended` / `card.started` with `formatAgo` from `domain/time.ts`. The feed can call `runningSubtitle` and lose its own copy.
- An entry ahead of the clock (craft finding 4a) then reads `Terminou daqui a 3h 21min`, which is a sentence; with the colon it read `Terminou: daqui a 3h 21min`.
- Owner's call: if the feed's start is the fact a parent wants (when the next feed is due), make both pages say `Começou há …` instead. The point is one label for the slot on both pages.

### 5. "Em curso..." is a second key for "Em curso" (unslop 11)

A running entry's subtitle uses `timer.inProgressEllipsis`; the recent list, the track and every other running label use `timer.inProgress`. The three periods add nothing: the hero counts and the glyph is ringed.

- Before: `Em curso...`
- After: `Em curso`
- Where: `i18n.ts` `timer.inProgressEllipsis` (goes) and `timer.inProgress`; used in `logger/timer-labels.ts` (`runningSubtitle`) and `logger/breast-form.tsx:60`.

### 6. The removed-elsewhere notice narrates the dock (U4)

A logger page whose entry or event type was removed elsewhere keeps the page and shows the reason in the dock, with no Guardar and no remove button. The second sentence says what the empty dock already shows.

- Before: `Este registo foi removido, noutro separador ou pelo assistente. Não há nada para guardar aqui.`
- After: `Este registo foi removido noutro separador ou pelo assistente.`
- Before: `Este tipo foi removido noutro separador. Não há nada para guardar aqui.`
- After: `Este tipo foi removido noutro separador.`
- Where: `i18n.ts` `form.entryGone` and `form.typeGone`, shown by `GonePage` in `logger/edit-frame.tsx`. The `/design` dock card ("Removed elsewhere") shows the new text once the key changes. The comma before "noutro" goes too: it split the sentence for no reason.

## Kept on purpose

- **The state word (ACORDADO HÁ, A DORMIR) is small uppercase over the number** (U1, `today/today.css:293`, `today/current-state.tsx`). It looks like an eyebrow but it is the state, rendered from `nowState`, and it is the `role="status"` that speaks. `DESIGN.md` Principle 4 puts the state into words.
- **The HOJE pill on Dia** (U1 by the counter, U9 by shape, `day/day.css:395`, `day/day-header.tsx:28`). It renders only when the chosen day is today, so it passes the real-state test.
- **The track's hour labels and the wheels' two-digit numbers** (U2, `day/journal-track.tsx:73`, `logger/drum.tsx:17`). They are clock readings in real order, not decoration. The two hits in `day/day-screen.test.tsx` are a test.
- **"Muda uma hora para registar o que já passou, ou toca em Iniciar."** (U4, `i18n.ts` `form.untouched`). It names a visible button, but it is the reason Guardar refuses on an untouched new sleep (craft finding 6), and `DESIGN.md` says a control is never off without one.
- **"Pode retomar este quando esse terminar."** in the running-elsewhere notes (U4 allows it, `i18n.ts` `form.sleepRunningElsewhere`, `form.feedRunningElsewhere`, `form.timerRunningElsewhere`). It says what to do next.
- **"Amamentação · D" in a recent row and "Vitamina D · 2 gotas" in the medicine panel** (U6). Each joins a name with the one value that tells two rows apart. A parent acts on both.
- **"próximo lado" under the suggested side** (U7, `i18n.ts` `breast.next`). The fill already marks the side, but Principle 4 says state is words first and colour on top.
- **The note counter `0/3000`** (U7, `logger/rows.tsx`). A limit the parent cannot guess, and the change refuses a note it would cut instead of trimming it. `DESIGN.md` lists it under the note field. An optional refinement for `DESIGN.md`: show it only near the limit.
- **The coloured dots in Dia's summary** (U10, `day/day-summary.tsx`). Not a status dot: each is the activity's colour, the key to the track's blocks below, `aria-hidden`, and named in `DESIGN.md` (Day summary).
- **The glyph tile in recent rows and over a logger page** (U11, `ui/activity-glyph.tsx`). The "icon in a tinted box" tell, but here it is the activity's identity across circles, rows, track and logger, a custom type's icon is the parent's own choice, and the ring on it is the running state. `DESIGN.md` (Activity glyph) asks for it wherever an entry is named.
- **"desde as 16:00" under Hoje's big number.** A different fact from the duration (the clock time), and the state card's own line in `DESIGN.md`.
- **The en dashes in ranges** (`18:15 – 18:45`, `14:48 – 16:00`) and the parentheses in the screen-reader gauge text (`i18n.ts` `hint.gauge*`). Ranges are allowed by the skill, and the gauge text is never on screen.

## Overlaps with the craft review

| Here | Craft review | How they relate |
|---|---|---|
| Cut 1 (asleep panel line) | Finding 13 (awake panel line), fixed in #204 | Same fix, the other state. Craft looked at the awake screenshot only. |
| Cut 6 (removed-elsewhere copy) | Finding 2, copy written in #202 | Trims the copy #202 wrote; the behaviour stays. |
| Cut 4 (subtitles) | Finding 4a, "daqui a" in #204 | Keeps 4a's wording and drops the colon around it. |
| Kept: `form.untouched` | Finding 6, fixed in #203 | The hint is craft's fix; this review keeps it. |
| Kept: the `0/3000` counter, the glyph tile | Not raised | `DESIGN.md` decisions; listed so the next review does not raise them again. |
| Not raised again | Findings 7 (side labels), 9 (save-failed copy), 14 and 17 (sheet titles) | The copy those fixes wrote passes U1 to U16; nothing to cut. |

Craft finding 18 (the frame before the log loads) is not copy and stays open there.

## Tasks

- [ ] Cut 1: `today/sleep-panel.tsx`, `i18n.ts` `panel.asleepSince`: drop the asleep line, remove the key, update the `/design` panel card's "Sono, asleep" caption and the tests that read the line (U14).
- [ ] Cut 2: `today/breast-panel.tsx`, `i18n.ts` `panel.lastFeed`: drop the last-feed line, or keep it only while feeding (owner's call first) (U14).
- [ ] Cut 3: `i18n.ts` `action.medicineAgain`, `action.repeatNamed`; `today/instant-panels.tsx`, `today/custom-panel.tsx`: the repeat button reads "Registar de novo" / "Log again"; decide whether the full text moves to `aria-label` (U14, U6).
- [ ] Cut 4: `logger/timer-labels.ts` `runningSubtitle`, `logger/breast-form.tsx:59-61`: one subtitle for both pages, "Terminou há …" with no colon (or "Começou há …" on both, owner's call) (unslop 11, 14).
- [ ] Cut 5: `i18n.ts` `timer.inProgressEllipsis`: remove; `runningSubtitle` and `breast-form.tsx` use `timer.inProgress` (unslop 11).
- [ ] Cut 6: `i18n.ts` `form.entryGone`, `form.typeGone`: drop "Não há nada para guardar aqui." and the comma before "noutro" (U4).
- [ ] Age line: `ageLineLong` in `domain/view.ts:293-301` builds "6 meses e 24 dias · semana 30" with copy outside `i18n.ts`. Move it to a key through `fill()`. Then decide whether "semana 30" stays: it is the same age in a second unit after a "·" (U6). The same goes for `formatAgo`'s "há" and "daqui a" in `domain/time.ts:205-213`.
- [ ] Voice: the in-scope pt-PT copy mixes *tu* and *você*. *Tu*: `form.untouched` ("Muda", "toca"), `notice.saveFailed` ("Liberta", "sai", "tenta"), `notice.saveFailedRetry` ("Tenta"), the `form.*` problems ("Indica", "Escolhe"). *Você*: `form.sleepRunningElsewhere`, `form.feedRunningElsewhere`, `form.timerRunningElsewhere` ("Pode retomar"), `log.otherRunning` ("Pare-o"), and outside scope `routine.*`, `cloud.*`, `assistant.*`, `eventType.timerRunning`. `PRODUCT.md` asks for plain pt-PT but names no register. Pick one, write it into `PRODUCT.md`, and align the keys.
