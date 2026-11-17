# Craft review: Hoje, the sleep and feed loggers, and the sheets

A one-off design review made with the [craft](https://github.com/diego3g/craft) skills `craft-states` and `craft-critique`, both in review mode: it changed no UI. `DESIGN.md` (#185) is the brief it was checked against. Where a craft default disagrees with `DESIGN.md`, the project wins, and the difference is noted once instead of being called a defect.

- **Date:** 2026-11-17, on `main` at `f82021b`.
- **Looked at:** `pnpm run screenshots` (390×844, frozen clock at 14:30, the sample day, reduced motion): every screen in the four skies, and the `/design` cards for the panel, recent list, dock, confirm and discard sheets, the empty states and the timer flow. Then the source of each screen.
- **Not rendered:** long names (80 characters), more contrast, a phone at 360px, and the moment before the log loads. The findings that need one of those to confirm say **needs a render**.
- **Paths:** a source path below that starts with neither `src/` nor `e2e/` is under `src/naptap/`.
- **Scope:** Hoje (`src/naptap/today/`), the sleep and feed logger pages (`src/naptap/logger/`: `sleep-form.tsx`, `new-sleep-form.tsx`, `breast-form.tsx`, `new-breast-form.tsx`, `edit-frame.tsx`, and `edit-entry-screen.tsx` and `new-entry-screen.tsx`, which open them; the custom and instant forms those two also open are out of scope, except where finding 2 names them), and the sheets (`ui/confirm-sheet.tsx`, `ui/discard-question.tsx`, `ui/picker-sheet.tsx`, the confirms inside `logger/edit-frame.tsx`, `account/baby-sheet.tsx`). Dia, Rotina, Conta, the cloud copy and the assistant inbox are out of scope.

craft-states asks you to stop after the state list for approval before drawing. This review draws nothing, so the list is written down here for the person to approve or trim before any of it is built.

## Findings, ranked

Ranked by craft-critique's impact scale: **P1** blocks or misleads, **P2** slows the parent down, **P3** looks careless. Each finding gives the problem, where it is, why it matters and the fix it suggests. A fix that touches a shared piece says so: it goes through craft-system, `/design` and `DESIGN.md` together.

### P1: blocks or misleads

1. **The sun or moon covers Hoje's state word around midday.** At 14:30 the sun sits on "ACORDADO HÁ", hiding "HÁ", and the arc's small marker sits on "ACORDADO". This shows in every sky (`*-today.png`, `*-today-sleep-panel.png`). Where: `today/sky-arc.tsx`, `today/sun-path.tsx`, `.naptap-*` arc and state rules in `today/today.css`. Why: the state word is the first thing a parent reads, and it is what Principle 4 ("Say it, don't flash it") puts the state into. Fix: keep the label clear of the arc's top, either by drawing the state word under the big number or by making the arc taller than the text block. Check it at 06:00, 12:00, 14:30 and 18:00.

2. **A logger page closes without a word when what it is about disappears.** If another tab removes the entry, or the assistant's **Desfazer** removes it, its edit page unmounts and any edits typed there are lost silently (`logger/edit-entry-screen.tsx`, `if (missing) onClose()`). A new-entry page for a custom type does the same when the type is removed under it (`logger/new-entry-screen.tsx`). Why: this is the "changed while viewing" state. Losing typed work with no message reads as a crash. Fix: keep the page, show a problem in the dock that names what went (the entry on the edit page, the event type on the new-entry page), turn Guardar off, and leave Voltar as the way out. The copy is to be decided, in pt-PT and English through `t()`.

3. **Two primary buttons in one dock.** On a running sleep's edit page the dock has **Parar** (`StopButton`) *and* **Guardar**, and both are `.naptap-button-primary`. A finished sleep has **Retomar** + **Guardar**, and a paused feed has **Terminar** + **Guardar**. Where: `logger/buttons.tsx` (all three buttons take `naptap-button-primary`), `logger/edit-frame.tsx` (Guardar is primary unless `quietSave`), `sleep-form.tsx`, `breast-form.tsx`. Why: `DESIGN.md` says one primary per screen, and at night two rings side by side leave the eye no single next step. Fix: decide which one leads in each state. Running: **Parar** leads and Guardar is quiet (`quietSave`, as the new pages already do). Finished: **Guardar** leads and **Retomar** is secondary. This changes a shared piece, so go through craft-system and update the dock card on `/design`.

4. **An entry later than the clock reads "há <1min".** The sample day in the screenshots ends at 17:56 but the clock is frozen at 14:30. The finished feed at 17:51 then says "Começou: há <1min", and Hoje says "Último sono há 5h 16min" above a list holding a nap at 14:48–16:00. Where: `formatAgo` in `domain/time.ts` and `breast-form.tsx` (subtitle), `lastRunLabel` in `domain/view.ts`, and `sampleStateForNow` in `domain/sample.ts` with `e2e/screenshots.spec.ts`. Why: a phone clock that was moved, or travel across time zones, really produces this. The screen contradicts itself and says nothing true. Fix, in two parts. (a) Give the app a state for "ahead of this clock", such as a subtitle "Daqui a 3h 21min" or "Mais tarde hoje", with copy to be decided. (b) Separately, cut the sample day at the frozen clock, so screenshots show a coherent day. Until then every review of these images has to see past it.

### P2: slows the parent down

5. **A control can vanish with no reason given.** **Retomar** disappears from a finished sleep while another sleep runs, and the side buttons disappear from a finished feed while another feed is open. Where: `sleep-form.tsx` (`openSleep(store) ? null : <ResumeButton …>`), `breast-form.tsx` (`entry.endedAt === null || !openBreast(store)`). Why: a parent who resumed yesterday's habit looks for the button and finds an empty dock. A state with no way out breaks craft's "no state without a way out" rule. Fix: keep the button disabled, with one line under it ("Já há um sono a decorrer"), or a link to the running entry.

6. **Guardar is disabled with nothing saying why.** On a new sleep it waits for a change, and on a new feed for time on a side. Where: `new-sleep-form.tsx` (`saveDisabled={!dirty}`), `new-breast-form.tsx` (`saveDisabled={!fed}`). Why: `DESIGN.md` says a disabled button never stands in for a message. A parent who wants to log a past feed taps Guardar and nothing happens. Fix: a quiet hint above the dock ("Escolhe a duração de um lado"), or keep Guardar on and refuse with the form's own problem line.

7. **The feed's side buttons have three different labels.** On Hoje's panel they read **E ▶**, **D ▶** and **Parar E**; on the edit page **(E) Retomar** and **(D) Parar**; on the new page **Esquerdo** and **Direito**. Where: `today/breast-panel.tsx`, `logger/timer-labels.ts` (`sideLabel`), `new-breast-form.tsx`. Why: the same action looks different on every screen, and "(E) Retomar" reads like a footnote. Fix: one pattern everywhere, such as "Retomar E" and "Parar D", with the full side name where there is room. This changes copy only, through `t()` and `fill()`.

8. **A pressed choice at night barely shows.** At night a pressed choice (Fralda's **Ambas**) is lavender-a16 on glass, almost the same as the unpressed chips (`night-dock.png`). Where: the night rule `.sky.sky-night .naptap-edit-choices .naptap-button[aria-pressed="true"]` in `shell.css`, and its twin for the pick-one chips (`button.naptap-edit-pick-one`) in `logger/logger.css`. Why: craft's "the active item stands out from its container". The Moonlight Rule forbids a white fill, but not a firmer edge. Fix: add a still lavender ring or a heavier label weight on the pressed chip at night. Keep the box size, since the edge should already be there and transparent at rest. This changes a shared piece (Choice), so go through craft-system.

9. **The shell's save-failed bar names no next step.** "Não foi possível guardar neste telemóvel." gives no way out. Where: `shell.tsx` (`.naptap-save-alert`), `i18n.ts` (`notice.saveFailed`). Why: craft wants every failure to say what to do and who does it. A full phone or a private window is the usual cause, and the parent cannot guess that. Fix: add the next step to the copy (free up space, leave private browsing). Consider showing when it clears.

10. **Long names wrap instead of truncating.** The baby's name (up to 80 characters) in Hoje's top row has no clamp, and a recent row's title (a medicine or custom type, up to 80) wraps and breaks the 44px row rhythm. Where: `.naptap-top h1` in `today/today.css`, `.naptap-item-grow` in `today/today.css`, `maxLength={80}` in `account/baby-sheet.tsx` and `logger/instant-form.tsx`. Why: these are craft's "very long text" state and the "row titles on one line" rule. **Needs a render** with "Maria Fernanda de Albuquerque Santos" and an 80-character medicine name. Fix: one line with an ellipsis for the row title, and two lines at most for the name.

11. **The `/design` "Refused save" frame does not show a refusal.** The dock card's third frame says "the problem sits above Guardar", but the render shows no problem line (`*-dock.png`). The likely cause is that `TapSave` submits an unchanged diaper, a change with nothing to do, so the save never reaches the write that `failSaves` makes fail. Where: `design/navigation.tsx` (`AfterFailedSave`, `DockCard`). Why: the board is the reference for every agent and reviewer, and a frame that lies hides the state it names. Fix: edit a field before the tap, or render the problem directly. Then check that every frame on `/design` with a failure caption actually shows the failure.

### P3: looks careless

12. **"Mais detalhes" contradicts its description.** `DESIGN.md` lists Mais detalhes among the secondary buttons (white-a16 fill), but the panels draw it as a transparent button with a border. `/design` shows that look as its own "Form link" state. Where: `.naptap-form-link` (`today/today.css`), used in `sleep-panel.tsx`, `breast-panel.tsx`, `instant-panels.tsx`, `custom-panel.tsx`; the buttons section of `DESIGN.md`. Why: craft says the same piece should look the same everywhere, and a real variation should be named where people read the rules. Fix: give the form link its own entry under Buttons in `DESIGN.md` (when to use it, and that it is not a text link), or make it the secondary button.

13. **The sleep panel repeats the state card.** "Último sono há 5h 16min" sits directly under "ACORDADO HÁ 5h 16min". Where: `today/sleep-panel.tsx`. Why: the rule "When in doubt, remove". The panel's first line could say something the card does not, such as the last sleep's length. Fix: drop the line while awake, or show the last sleep's span.

14. **There are two confirm sheets.** `ui/confirm-sheet.tsx` (`ConfirmSheet`, with `busy`, portal to the sky) and the private `Confirm` in `logger/edit-frame.tsx` (no `busy`, no portal, order swapped by `danger`) draw the same sheet. Why: two copies of one piece drift apart. Today only `ConfirmSheet` can show a busy state. Fix: route the logger's confirms through `ConfirmSheet` (extend it with the discard variant). This goes through craft-system.

15. **The confirm sheet's busy state is faint.** Only **Remover** is disabled, and its faded label is close to the enabled one on day (`day-confirm.png`). **Manter** stays live, which is right, but nothing says something is running. Where: `ui/confirm-sheet.tsx`, `.naptap-button:disabled` in `ui/ui.css`. Fix: keep the label in place and add a spinner over it, the same width. Or accept it, since the actions are local and fast, and record the decision.

16. **A finished entry's hero shows seconds.** The finished feed's hero reads "5min 3 s". Principle 4 keeps the big number in whole minutes, with seconds only on running rows and live cards. Where: `durationLabel` in `logger/timer-labels.ts`. This is an open question rather than a defect: the side wheels are edited to the second, so the seconds may be on purpose. If so, write it into `DESIGN.md`.

17. **The sheet version of the discard question has two titles.** Inside the baby sheet, "Bebé" (the sheet's title) sits over "Alterações por guardar" (`*-discard.png`). Where: `ui/discard-question.tsx`, `account/baby-sheet.tsx`. Fix: let the question replace the title while it shows.

18. **The frame before the log loads has no sky phase class.** It renders `main.sky` without `sky-<phase>`, so the first paint may use a fallback background before the gradient arrives. Where: `shell.tsx` (`if (!ready)`). **Needs a render** on a slow device. Fix: compute the phase from the clock (it does not need the log) and set it on the empty frame.

### Differences from craft defaults, not defects

- **An empty Hoje invites nothing.** The `/design` "Empty states" card says nothing invites a first entry beyond the circles, and `DESIGN.md` forbids an onboarding card. Craft would add an empty-state piece with an action. The project's choice stands. The one trace of it worth a look is the list card holding only "Ver o dia todo", which leads to an empty Dia.
- **No toast and no undo after a one-tap log** (Principle 2). Craft's "finished just now" and "undo window" states are answered by the new row.
- **Hover and cursor rules** do not apply: this is a touch-first app.

## Missing states, per screen

craft-states walks five groups: Data, System, Activity, People and Interaction. Interaction states (pressed, focus, disabled) come from `/design` and are not repeated here. A state that is already covered by code and `/design` is not listed.

### Hoje (`today/today-screen.tsx`)

| Group | State | Status | What the screen should show |
|---|---|---|---|
| Data | Very long baby name | **missing** | See finding 10: a clamp in `.naptap-top h1`. |
| Data | Very long row title (medicine, custom type) | **missing** | See finding 10: one line with an ellipsis. |
| Data | Many custom types (8+ circles) | **open question** | The circle row scrolls sideways. Is there a hint beyond the cut-off circle, and is **Novo tipo** still findable? Needs a render. |
| Data | Entry later than the clock | **missing** | See finding 4. |
| Data | Night carried over from yesterday | covered | The row keeps its real start (`recent-items.ts`). |
| Data | No birth date | covered | **Definir nascimento** in the top row. |
| Data | No name | **open question** | The `h1` renders a blank and the avatar a "·". Should the top row say "Bebé" or prompt for the name the way it prompts for the birth date? |
| System | Before the log loads | **needs a render** | See finding 18. |
| System | Storage unavailable or full | partly | The shell bar shows, but with no next step (finding 9). |
| System | Log recovered after a bad save | covered | `notice.recovered`. Does it stay until reload, and is there a way to dismiss it? |
| System | Changed in another tab | covered | Through `storage` events. |
| Activity | Sleep and feed running at once | **open question** | `nowState` picks one. The panel and orbs show both running, but the state card shows one word. Is that the intended priority? |
| Activity | Feed paused (from the edit page) | covered | The panel shows resume, the other side and **Terminar**. |
| People | Assistant added rows | covered | The toast with **Desfazer**. |

### Sleep logger (`logger/sleep-form.tsx`, `new-sleep-form.tsx`)

| Group | State | Status | What the page should show |
|---|---|---|---|
| Data | New, untouched | partly | Guardar is disabled with no reason (finding 6). |
| Data | Pausa longer than the sleep | covered | The problem sits under the Pausa row. |
| Data | Overlaps another sleep | covered | `SleepOverlapNote`, a warning that saves anyway. |
| Data | Very long note (3000) | covered | A counter; the change refuses what it would cut. |
| System | Entry removed while open | **missing** | See finding 2. |
| System | Save refused or failed | covered | The dock problem; the page stays open. |
| Activity | Running | partly | Two primaries (finding 3). |
| Activity | Finished, another sleep running | **missing** | Retomar vanishes (finding 5). |
| Activity | Running across midnight or a DST change | **open question** | The hero and subtitle come from real instants, but the start wheel shows yesterday's date chip. Needs a render on 2026-10-25, Europe/Lisbon. |

### Feed logger (`logger/breast-form.tsx`, `new-breast-form.tsx`)

| Group | State | Status | What the page should show |
|---|---|---|---|
| Data | New, no time on either side | partly | Guardar is disabled with no reason (finding 6). |
| Data | Time on both sides | covered | The "Primeiro lado" row appears. |
| Data | Typed end before the sides fit | covered | `form.breastEndEarly` in the dock. |
| Data | Typed Pausa ends after now | covered | The problem sits under the Pausa row. |
| Data | Entry later than the clock | **missing** | See finding 4. |
| System | Entry removed while open | **missing** | See finding 2. |
| Activity | Running one side | covered | That side reads **(D) Parar**, the other **(E) Retomar** (label, finding 7). |
| Activity | Paused | partly | **Terminar** and Guardar are both primary (finding 3). |
| Activity | Finished, another feed open | **missing** | The side buttons vanish (finding 5). |

### Sheets (`ui/confirm-sheet.tsx`, `ui/discard-question.tsx`, `ui/picker-sheet.tsx`, `logger/edit-frame.tsx`, `account/baby-sheet.tsx`)

| Group | State | Status | What the sheet should show |
|---|---|---|---|
| Data | Long title (a remove question naming a long custom type) | **needs a render** | "Remover a <80-character name> das 16:03?" should wrap to at most 3 balanced lines (`text-wrap: balance`). |
| Data | Picker with many choices (36 icons, 60 colours) | **open question** | `DESIGN.md` says not to use a sheet for content that scrolls far. Does the picker fit at 360×640 with the keyboard closed? |
| System | Answering | partly | Only `ConfirmSheet` has `busy`, and it is faint (findings 14, 15). The logger's own confirms have none. |
| System | Remove failed | covered | The sheet stays open with `notice.saveFailedRetry`. |
| System | The thing asked about changed in another tab | **missing** | A remove question stays open after another tab already removed the entry. Remover then answers a question that no longer applies. Tied to finding 2: close the question and say why. |
| System | Discard, then Guardar refused | covered | The sheet closes and the form shows why. |
| Activity | Opened over the keyboard (baby sheet) | **needs a render** | `interactiveWidget: "resizes-content"`. Does the sheet's foot stay above the keyboard at 360px? |
| Interaction | Escape and backdrop | covered | Both answer no; focus is trapped (`use-modal-focus.ts`). |

## Order of work

1. Finding 1 (the state word under the sun) and finding 11 (the `/design` frame), since both hide a state from everyone looking.
2. Findings 2 and 5, together with the sheets' "changed in another tab" state. They are one decision about what a page says when the log moves under it, and it may deserve an ADR.
3. Finding 3, the dock's primary per state, through craft-system with the dock card on `/design`.
4. Findings 6, 7 and 9, which are copy and hints only.
5. Finding 4(b) in the screenshot harness, so the next review's images are coherent. Then decide 4(a).
6. The P3 items and the open questions, as `DESIGN.md` decisions.

## What was done

The findings were fixed in four stacked PRs after this review. Decisions taken along the way: the state's own action leads the dock (finding 3), an entry ahead of the clock reads "daqui a 3h 21min" (4a), and a logger hero keeps its seconds (16).

| PR | Findings |
|---|---|
| #201 | 1 (the next sleep moves under the horizon), 4(b) (the sample day stops at now; the screenshots run at 18:30, Europe/Lisbon), 11 (the refused-save frames pick a choice first, and a board test holds them) |
| #202 | 2 and 5, and the sheets' "changed in another tab" state (`GonePage`, `DockNote`) |
| #203 | 3 (one primary per dock state, held by a test), 6, 7 and 9 |
| #204 | 4(a), 8, 10, 12, 13, 14, 15 (recorded, no spinner), 16 (recorded), 17 |

**Still open:** finding 18. A real fix needs an inline script before first paint that copies the sky rule and reads the pinned sky, so it is a decision of its own. The open questions in the states tables (the empty name, a sleep and a feed at once, the picker at 360×640, a sheet over the keyboard, a running sleep across a DST change) were not taken up.
