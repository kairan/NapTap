# Daybook current-code fixes checks

Profile: light
Plan: `.specs/features/daybook-current/plan.md`

26 checks in 7 slices · 0 one-way doors · 0 open, of which 0 block

## Checks

### S1 - Medicine name label · 2 files · ~8 KB · ~2k

**C1** - The medicine logger in Portuguese labels the name field "Nome" and not "Grupo", with no folder icon (FIX-01, AC 1, AC 3) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C1 medicine name label in Portuguese"`

**C2** - The medicine logger in English labels the name field "Name" and not "Group", with no folder icon (FIX-01, AC 2, AC 3) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C2 medicine name label in English"`

### S2 - Sleep pause row · 2 files · ~6 KB · ~2k

**C3** - A finished sleep logger does not show "Pausa" or "Pause" (FIX-02, AC 4) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C3 finished sleep has no pause row"`

**C4** - A paused breast logger shows an editable pause row labelled "Pausa" in Portuguese and "Pause" in English (FIX-02, AC 5) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C4 paused breast keeps an editable pause row"`

### S3 - Sample seed · 1 file · ~6 KB · ~2k

**C5** - saveDaybook JSON has no seed property and no isaac-2026-09-28 (FIX-03, AC 6) — done
Proof: `npm run test -- src/daybook/storage.test.ts -t "C5 saveDaybook omits the sample seed"`

**C6** - A version-1 document that still has seed isaac-2026-09-28 and one valid sleep loads that sleep with recovered false (FIX-03, AC 7) — done
Proof: `npm run test -- src/daybook/storage.test.ts -t "C6 loadDaybook keeps a sleep saved with the sample seed"`

**C7** - A missing Daybook key loads an empty entries list and a baby name of empty string (FIX-03, AC 8) — done
Proof: `npm run test -- src/daybook/storage.test.ts -t "loadDaybook returns an empty log when the key is missing"`

### S4 - Delete confirmation · 3 files · ~12 KB · ~3k

**C8** - Trash on an existing sleep keeps it and shows "Remover este registo?", "Manter", and "Remover" (FIX-04, AC 9) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C8 delete confirm in Portuguese"`

**C9** - Trash on an existing sleep in English shows "Remove this from the log?", "Keep", and "Remove" (FIX-04, AC 9) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C9 delete confirm in English"`

**C10** - Choosing Manter or Keep leaves the sleep in the log and leaves the logger open (FIX-04, AC 10) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C10 keep leaves the sleep and the logger open"`

**C11** - Choosing Remover after a successful write removes the sleep and closes the logger (FIX-04, AC 11) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C11 remove deletes the sleep and closes"`

**C12** - A failed write after Remover keeps the sleep and shows "Não foi possível guardar neste telemóvel." (FIX-04, AC 12) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C12 failed remove keeps the sleep and shows the save notice"`

**C13** - Trash on a new unsaved medicine form closes it, adds no entry, and shows no confirm dialog (FIX-04, AC 13) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C13 new medicine trash closes without a confirm"`

### S5 - Past sleep · 2 files · ~8 KB · ~2k

**C14** - The idle sleep screen shows Iniciar, Começou, Terminou, and Guardar in Portuguese, and Start, Started, Ended, and Save in English (FIX-05, AC 14) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C14 idle sleep screen offers a past sleep form"`

**C15** - Guardar with start 2026-09-28 10:00 local and end 2026-09-28 11:00 local stores one completed sleep at those instants and closes the logger (FIX-05, AC 15) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C15 guardar stores a 10:00 to 11:00 sleep"`

**C16** - Guardar when the end is before the start adds no sleep and leaves the idle screen open (FIX-05, AC 16) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C16 end before start does not save"`

**C17** - Guardar when the start or the end is after now adds no sleep and leaves the idle screen open (FIX-05, AC 17) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C17 a future end does not save"`

**C18** - An already open sleep shows that sleep, hides the past-sleep end field, and does not add a second sleep (FIX-05, AC 18) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C18 an open sleep hides the past sleep form"`

### S6 - Circle captions · 1 file · ~4 KB · ~1k

**C19** - The caption under a home activity circle includes text-sm and does not include text-[10px] (FIX-06, AC 19) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C19 circle caption uses text-sm"`

### S7 - Controls that do nothing · 4 files · ~16 KB · ~4k

**C20** - The home renders no control with aria-label Search or Notifications (FIX-07, AC 20) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C20 home has no search or notifications"`

**C21** - Home entry rows do not render a comment icon or a download icon (FIX-07, AC 21) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C21 home rows have no comment or download icon"`

**C22** - The sleep, breast, and medicine loggers do not render the group row, the attachments row, or the plus control (FIX-07, AC 22) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C22 loggers omit group attachments and plus"`

**C23** - The timeline renders no control with aria-label Download (FIX-07, AC 23) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C23 timeline has no download control"`

**C24** - The nav shows Início, Linha de tempo, and Conta in Portuguese and Home, Timeline, and Account in English, and not Estatísticas, Statistics, Desenvolvimento, or Development (FIX-07, AC 24) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C24 nav is home timeline and account"`

**C25** - Tapping the sleep circle opens the sleep logger and leaves the sleep count unchanged (FIX-07, AC 25) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C25 the sleep circle opens the logger without logging"`

**C26** - The home still shows "A hora da soneca segue a idade do bebé." (FIX-07, AC 26) — done
Proof: `npm run test -- src/daybook/current-fixes.test.tsx -t "C26 the prediction sentence stays on the home"`

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| medicine name locale (2) | pt C1 · en C2 | - |
| delete confirm outcome (3) | keep C10 · remove saved C11 · remove failed C12 | - |
| past sleep time (3) | 10:00-11:00 C15 · end before start C16 · future end C17 | - |
| seed document (2) | new save C5 · saved with seed C6 | - |
| inert control (5) | search and bell C20 · row icons C21 · logger chrome C22 · timeline download C23 · nav tabs C24 | - |

- Claims naming a visible string: C1, C2, C4, C8, C9, C12, C14, C24, C26 - each proof renders that string
- No other check claims more than the single case its proof exercises

## Swept

- validation: C16, C17
- failure modes: C12
- idempotency: n/a - repeating Guardar is a second completed sleep only after the first one has closed the screen, and a second Remove is not offered once the entry is gone
- authorization: n/a - there is no account
- concurrency: n/a - one tab and the existing last localStorage write still wins
- data lifecycle: C5, C6
- dependency failure: n/a - no network call
- state transitions: C11, C15, C18
- observability: n/a - no log or metric requirement; the save notice in C12 is the failure signal

## Handoff

Intended split, with the arithmetic, written before any code:

- The screens, log, storage, and catalog this change touches are 90063 bytes, about 23k tokens, under the 150k budget. One builder, no split.
