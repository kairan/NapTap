# PRD (as built): NapTap and Daybook

| | |
| --- | --- |
| **Type** | As-built product requirements. It describes what the app does today, not what it should do next |
| **Date** | 5 October 2026 (amended 10 October 2026 for custom event types, glossary, and logger confirmations) |
| **Source of truth** | Daybook at `/` as implemented in this repo (`GLOSSARY.md`, this file, and `src/daybook/`). The Daybook baseline *before* custom types was commit `9ee2b8f`. |
| **Companion** | `daybook-redesign.md` in this folder proposes the redesign. Domain vocabulary for Daybook at `/` lives in `GLOSSARY.md` at the repo root |

> Everything below describes Daybook and Legacy NapTap as built on current `main` (route `/` for Daybook; `/daybook` redirects to `/`).

---

## TL;DR

- **NapTap is one Next.js app with two baby-care tools**, both saved on the phone. Daybook can also keep an optional cloud copy for a parent who signs in (section 2.12), and let an outside assistant queue entries for the phone to add (section 2.13); legacy never leaves the phone:
  - **Daybook** at `/` is the default and the main product.
  - **Legacy NapTap** at `/legacy` is the earlier tracker, kept for existing users.
- **Daybook logs five built-in activities:** sleep (timer), breastfeeding by side (timer with pause and resume), medicine, diaper, and health. Parents can also define up to **twelve custom event types** (instant or timer), each with a name and icon, shown as extra circles on Home.
- **Daybook shows** a day view and a multi-day timeline, in Portuguese (default) or English.
- **Its core promise is that nothing gets lost.** Changes are kept only after they are written to the phone's storage, a corrupt save is recovered with a notice, and Daybook never touches the legacy log.
- **The code is well tested:** 297 automated tests, with CI running lint, typecheck, and tests on every pull request.
- **A sleep that already happened can be typed in** on the idle sleep screen, with a start and an end. Deleting an existing entry asks first.
- **The home shows only controls that do something.** The bottom bar is Início, Linha de tempo, and Conta. Search, notifications, comments, download, groups, attachments, and the Statistics and Development tabs are not on screen.

---

## Problem Statement

Parents of a young baby need to remember when the baby last slept, fed, had medicine, or had a diaper change. They also need to know how long things lasted, so they can spot patterns and answer questions from a partner or the paediatrician. They do this on a phone, often at night with one hand. Many don't want to create an account or send their baby's data to a server, so the account is optional. Losing or replacing a phone loses the whole history, and the optional cloud copy is for that case. Memory fails at 3am, and paper notes get lost. In Portugal, most tracking apps are English-first or behind a paywall.

## Solution

A local-first web app that records the baby's day on the parent's phone:

- **Timers** for sleep and breastfeeding, so the parent taps Start and Stop instead of doing time maths. Breastfeeding tracks left and right separately. A sleep that already finished can be entered with its start and end, without running the timer.
- **Quick forms** for medicine, diaper, and health entries, and for **custom instant** types the parent defines.
- **Optional custom timers** (for example bottle or bath) with the same start/stop pattern as sleep, one open timer per custom type.
- **A home view of one day:** how long ago each activity last happened, a 24-hour strip of the day, totals, and the list of entries.
- **A timeline** of day strips going back in time, filterable by activity.
- **Portuguese (`pt`, default) with English (`en`) available.** The choice persists.
- **Storage on this phone,** which stays the source of truth (the optional cloud copy in 2.12 is a backup of it), with clear notices if saving fails or a saved log can't be read.

---

## 1. Product scope today

### 1.1 Routes

| Path | What it serves |
| --- | --- |
| `/` | Daybook (page title "Daybook") |
| `/legacy` | Legacy NapTap (page title "NapTap") |
| `/daybook` and `/daybook/*` | Permanent redirect to `/`. Anything after `/daybook` is dropped |
| Any unknown path | A "Page not found" page linking to Daybook and Legacy NapTap |

There is no in-app link from Daybook to the legacy app, except the one-time banner described in section 2.9.

### 1.2 Platform

- **Built for phones:** the content is at most 560 px wide, with a device-width viewport and a dark theme colour.
- **Runs in any modern browser.** There is no app-store build, no service worker, and no offline install prompt.
- **Data lives in the browser's `localStorage` for this site:**
  - Daybook uses `naptap.daybook.v1`.
  - Legacy uses `naptap.v1`.
  - A one-time flag, `naptap.daybook.legacy-hint-dismissed.v1`, remembers that the legacy banner was closed.
- **All dates and times use the phone's local time zone.**

---

## 2. Daybook: functional behaviour

### 2.1 Activities and fields

| Activity | Logged as | Fields | Limits |
| --- | --- | --- | --- |
| Sleep | Timer | start, end (empty while running), note | At most one open sleep. The end can't come before the start |
| Breastfeeding | Timer made of side runs | session start and end, side runs (left or right, each with start and end), note | At most one open session, and at most one running side within it |
| Medicine | Instant | time, name, amount, unit (drops or ml), note | Name required, up to 80 characters. Amount above 0 and up to 10 000, rounded to 2 decimals |
| Diaper | Instant | time, condition (wet, dirty, or both), note | Condition required |
| Health | Instant | time, title, note | Title required, up to 80 characters |
| Baby | Profile | name, birth date | Name optional, up to 80 characters. Birth date can't be in the future |

- **Notes:** every entry has a note of up to 3 000 characters, trimmed, with an on-screen counter (`n/3000`) on the editors that show the field. The past-sleep form does not show it, and the sleep it saves has an empty note.
- **Sleep and breastfeeding can run at the same time.**

### 2.1.1 Custom event types and entries

| Concept | Behaviour | Limits |
| --- | --- | --- |
| Event type | Parent-defined label on Home (name, icon, timed or instant). Created from the dashed **Novo** circle | At most **12** types. Name required, up to **40** characters, **unique** (accent-insensitive). Six icons: bottle, bath, baby, solids, star, spark |
| Custom entry (instant) | One point in time, optional note | Time defaults to now; a future time is replaced with now on save |
| Custom entry (timer) | Start, end (empty while running), note | At most **one open timer per event type**. Timed custom entries can be open alongside sleep and breast |

- **Managing types:** the **Novo tipo de evento** logger lists existing types with remove. Removing a type deletes **all** its custom entries after confirmation. A failed save leaves the remove dialog open, like entry delete.
- **Logging:** tapping a custom circle opens that type's logger (timer or instant). Custom circles show the **type name only** (no "time since last" on Home).
- **Day strip and timeline:** instant custom types appear as point marks; timed custom types appear as duration spans with the type's icon.
- **Filters:** Home supports **multi-select** by built-in kind and by each custom type. Timeline supports **one** filter at a time among built-ins and custom types.
- **Deleting custom entries:** trash on an existing custom instant or timer opens the same **remove from log?** dialog as built-in loggers; a failed save keeps the entry and leaves the dialog open. Trash on a new unsaved custom instant closes without saving.

### 2.2 Home screen (Início)

From top to bottom:

1. **Header:** a green bar with the baby's initial (or a person icon), which opens the baby dialog when tapped, and the baby's name. There is no search icon and no notification icon.
2. **Activity circles:** the five built-ins in order sleep, breastfeeding, medicine, diaper, health, then **one circle per custom event type**, then the dashed **Novo** control to add a type. Tapping a built-in or custom circle opens that logger and creates nothing. Built-in labels use 14 px (`text-sm`); custom type names use 10 px. Built-in labels read:
   - **Sleep:** the running duration while a sleep is open (for example `1h 19min`). Otherwise the time since the last sleep ended (`há 2h 25min`).
   - **Breastfeeding:** while a session is open, the running side's total plus its letter (`44 s (E)`). Otherwise the time since the last session ended, plus the last side used (`há 43min (D)`).
   - **Medicine, diaper, health:** the time since the last entry.
   - **No entries:** no label.
   - **Custom types:** the type name only (no ago label on the circle).
   - **Time format:** `há <1min`, `há 25min`, `há 2h 25min`, `há 4d 5h`, and in English `<1min ago`, `25min ago`, and so on.
3. **Day selector:** previous and next arrows around a date line ("Hoje, segunda, 28 set.", "Ontem, …", or "Sábado, 26 set."). Tapping the date returns to today.
   - The range runs from the day of the first entry to today. You can't go past today.
   - Swiping left or right on the day strip (more than 40 px), or pressing the arrow keys while it has focus, also changes the day.
4. **Day strip:** a 24-hour bar with labels at 2, 4, … 22 h and night shading.
   - Sleeps are drawn as bars. A sleep crossing midnight is split between the two days. Bars longer than 55 minutes, or still running, show a crib icon.
   - Breastfeeding marks appear on the **start day only** (duration is not split across midnight on the strip). Sleeps split across days; timed custom types use icon spans on each overlapping day. Medicine, diaper, health, and instant custom types are point marks.
   - A now line shows only on today.
5. **"Previsões de sono" card:** a fixed sentence ("A hora da soneca segue a idade do bebé."). By design it shows no clock time and no countdown.
6. **Age and day summary:**
   - **No birth date:** the line reads "Definir nascimento" and opens the baby dialog.
   - **Birth date set:**
     - The line reads "Idade: 5m 6d (Sem. 23)", with the week of life.
     - Small count chips for each activity present that day.
     - An expandable list (collapsed by default) with:
       - **Sleep:** count and total time.
       - **Breastfeeding:** count, total, and per side ("Esquerdo: 34min Direito: 30min").
       - **Medicine:** count, the summed amount if every dose uses the same unit, and the names.
       - **Diaper:** count.
       - **Health:** count and titles.
       - **Custom types:** count per type when present that day.
   - **Filtering:** when birth date is set, tapping chips or summary lines filters the list and the strip by built-in kind or custom type. Several can be selected, and a selected line shows a check mark. With no birth date, only the age prompt is shown (no filter chips).
7. **Entry list for the selected day:**
   - **What appears:** every entry that overlaps that day. Running sessions come first, then completed ones, newest start first.
   - **Each row shows:** an activity icon and a time or time range. Ranges get a date prefix if the entry started on another day ("27 set., 19:48 - 02:44").
   - **Sleeps**, including an open sleep, get a sun icon (start between 07:00 and 18:59) or a moon icon.
   - **Value by activity:**
     - **Sleep:** the duration.
     - **Breastfeeding:** the time per side, or "Em curso" while running.
     - **Medicine:** the amount and unit, with the name as a title.
     - **Diaper:** the condition.
     - **Health:** the title.
   - **Interactions:**
     - Open **sleep** or **breast** rows show inline **Parar**, which stops the sleep or **ends the breast session** (not side switch). **Retomar** and per-side controls are only in the breast logger.
     - Open timed **custom** rows have no inline stop; use the logger.
     - Tapping a row opens its editor.
     - Rows have no comment icon and no download icon.
8. **Bottom navigation:**
   - Início, Linha de tempo, and Conta. The labels are 10 px.
   - Estatísticas and Desenvolvimento are not in the bar. Their words remain in the message catalog and are unused.
   - The bar is hidden while a logger is open.

### 2.3 Sleep logger

- **Idle (no sleep is open):**
  - The title is "A dormir", with an Iniciar button. Iniciar starts a sleep at the current time, and the same screen becomes that running sleep.
  - Under that, a past-sleep form: "Começou" defaults to now, "Terminou" starts empty, and Guardar writes one finished sleep with an empty note, then closes.
  - A start equal to the end is allowed. A missing time, a start or end in the future, or an end before the start does not save. The form stays open and shows "Indica um início e um fim no passado. O fim não pode ser antes do início." (English: "Enter a start and an end in the past. The end cannot be before the start.").
  - Going back with a changed start or end asks whether to discard or save. Guardar from that dialog saves when the times are valid. When they are not, the dialog closes and the error stays on the form.
- **Already open:** the logger shows that sleep. The past-sleep form is hidden, and Guardar cannot add a second sleep.
- **Running:**
  - Header elements: a Parar pill, the live duration, and "Em curso...".
  - An editable "Começou" date-time.
  - Notes with a counter.
  - A Guardar button that saves and closes, leaving the sleep running.
- **Completed:** "Terminou: há …", the duration, and editable "Começou" and "Terminou". There is no Pausa row. Sleeps have no pauses.
- **Time validation on an existing sleep:** a start in the future, or after the end, is rejected and the previous time is kept. The same goes for an end in the future or before the start.
- **Trash:** asks "Remover este registo?" with Manter and Remover (English: "Remove this from the log?", Keep, Remove). Manter leaves the sleep and the logger open. Remover deletes it and closes the logger when the write succeeds. If the write fails, the sleep stays, the dialog stays open, and the save-failed notice appears.
- **Back:** the header Back button stays tappable above the confirm dimmer. While the delete dialog is open, Back closes that dialog and leaves the logger open. A later Back asks about unsaved edits when there are any. If the discard dialog is already open, Back closes it and stays on the logger.
- **Not on this screen:** group, attachments, and plus.

### 2.4 Breastfeeding logger

- **Idle:** two buttons, "(E) Iniciar" and "(D) Iniciar" ("(L) Start" and "(R) Start" in English). Either one starts a session on that side.
- **Running session:**
  - The running side shows Parar and the other side shows Retomar.
  - Switching sides pauses the current side and starts the other, all in one session.
  - Pressing the side that is already running does nothing.
- **Duration and pause:**
  - The session duration is the sum of all side runs. Pauses don't count.
  - When no side is running, the "Pausa" row can be edited (HH:MM:SS), which moves the session end. The end never goes past the current time or before the last run.
- **Guardar:**
  - While a side is running, it keeps the session open.
  - When both sides are paused, it completes the session, ending it at the last run's end plus any pause adjustment.
- **Also available:** the start time can be edited, and there are notes. Trash uses the same confirm dialog as sleep. Group, attachments, and plus are not on this screen.

### 2.5 Medicine, diaper, and health loggers

- **One form shared by the three activities:**
  - **Medicine:** time, name, amount, and unit (gotas or ml), plus notes.
  - **Diaper:** three choices (Molhada, Suja, Ambas), time, and notes.
  - **Health:** title, time, and notes.
- **Time:** defaults to now. A future time is replaced with now on save.
- **Invalid input:** pressing Guardar does nothing and the form stays open. Unlike the past-sleep form, there is no error sentence.
- **Trash:** on an existing entry, the same confirm dialog as sleep. On a new form that has not been saved, trash closes the form, saves nothing, and does not ask.
- **Medicine name label:** the field is labelled "Nome" / "Name" and has no icon.
- **Not on this screen:** group, attachments, and plus.

### 2.6 Leaving a logger with unsaved changes

Going back from a logger with edits shows "Alterações por guardar" with two buttons, Descartar and Guardar. Without edits, the logger closes straight away. That includes the past-sleep form once its start or end has been changed. Header Back stays above the confirm dimmer so it can dismiss the topmost sheet. While a delete dialog is open, Back closes the dialog first and does not ask about edits yet. If the discard dialog is already open, Back closes it and stays on the logger instead of asking again. Running timers always stay running when the logger closes.

### 2.7 Timeline (Linha de tempo)

- **Day list:** one 24-hour strip per day, newest first, each with a date line.
- **Which days appear:** days without entries are hidden, except the day currently in view.
- **Date picker:** limited to the range from the first entry to today. Picking a day shows that day and the days before it.
- **Filter:** one built-in activity or one custom type at a time (tap again, or the clear control, to reset). The clear control is named "Limpar filtro" / "Clear filter". Kinds not selected fade out.
- **Download:** there is no download control.

### 2.8 Account (Conta)

- **Language:** two buttons, Português and English.
  - The choice is saved and survives a reload.
  - A first visit is Portuguese, even if the browser is in English.
  - The page's language attribute follows the choice while Daybook is open.
- **Baby profile:** edited from the header avatar, or from the "Definir nascimento" line on the home. The dialog asks for a name and a date of birth. A future date is ignored and the previous one is kept.
- **Development builds only:** a button loads a sample day for today and yesterday ("Carregar dia de exemplo (hoje e ontem)" / "Load sample day (today and yesterday)"). If the log already has entries, a name, or a birth date, the browser asks before replacing it. A `?sample` address does the same load, with the same confirm when the log already has data. Production builds do not show the button and do not load the sample.

### 2.9 Notices

| Situation | What the parent sees |
| --- | --- |
| The saved log is unreadable or not valid | "O registo guardado não pôde ser lido e foi limpo neste telemóvel." The log restarts empty and the empty state is saved |
| Saving fails (storage full, private mode, and so on) | "Não foi possível guardar neste telemóvel." The change is **not** applied on screen. A failed **entry** delete or **event type** remove also leaves the confirm dialog open. The notice stays until a later write succeeds. A command that changes nothing does not clear it |
| The legacy log has data and Daybook is still empty | A banner: "Este telemóvel ainda tem o registo NapTap antigo…", with "Abrir NapTap antigo" and "Fechar". Closing it is remembered |

### 2.11 Sky (`/sky`)

Experimental Daybook shell (default tab **Hoje**). Bottom navigation: **Hoje**, **Dia**, **Conta**; Dia holds a switch between the day journal, **Semana** (the multi-day timeline) and **Estatísticas**.

- **Início** one-tap writes sleep start/stop, breast side, end feed, and diaper condition; **Remédio** opens a confirm panel with the latest dose (same name, amount, and unit as the latest dose at or before now) and **Registar** writes it once. A five-second **Desfazer** bar appears after a successful one-tap or Registar. When medicine has no prior dose, the medicine form opens instead. Failed saves show the existing save-failed notice and change nothing.
- **Mais detalhes** on sleep, breast, diaper, and medicine, plus health and custom types, open the Sky page in create mode (no entry until the parent taps Iniciar or Guardar). **Novo** (defining a new event type) opens the Sky event-type page, which also lists existing types to remove. On `/` it still opens the classic screen.
- **Baby details** (the avatar, or the baby row in **Conta**) open a Sky sheet on the page with the name and birth date, not the classic dialog. A future birth date is not picked (the date field's maximum is today) and, if one is saved anyway, the sheet says it was not changed and stays open. `/` keeps the classic dialog.
- **Estatísticas** shows a seven-day sleep chart (feeds and diapers as marks), per-day sleep totals, and average sleep when any day has sleep.
- **Home** at `/` is unchanged: activity circles still create nothing until **Iniciar** or **Guardar**.

### 2.10 Language

- **Every visible string comes from one catalog with pt and en versions.** That covers navigation, timer verbs, notices, the past-sleep error, the delete and discard dialogs, the timeline clear control, the development sample-day button and its confirm, side names and letters, units, form labels, dates, and weekdays. The catalog still has unused keys for Statistics, Development, Group, and Attachments.
- **Side letters:** E/D in Portuguese, L/R in English.
- **Dates:** written by hand in each language ("28 set." / "28 Sep."), not taken from the browser's locale.

---

### 2.12 Cloud copy (optional)

Only on `/sky`, in a "Cópia na nuvem" / "Cloud copy" group on Conta, and only in builds made with `NEXT_PUBLIC_CLOUD_BACKUP=1` (off by default). A parent who never signs in sees no change and has the same data on disk as before.

- **Sign in:** the parent enters an email and gets a link. Opening it on the phone signs in. There is no password.
- **Link the phone:** signing in alone uploads nothing. If the phone has a log and the cloud has none, the parent answers "Copiar" (copy this phone's log) or "Começar vazio" (remove the log from this phone, after a confirm). If both are empty, or the cloud copy is already this phone's log, the phone is linked at once.
- **Copy in the background:** once linked, the log is copied about 10 seconds after the last change, at most once a minute, and when the app comes back to the foreground. Logging never waits for it, and a failed copy never undoes a Save. Conta shows a quiet line ("Copiado às 14:32", "Alterações por copiar"), never a toast.
- **Restore:** on a new phone, the parent signs in and restores the cloud copy. Only the baby profile, event types and entries are restored. The phone keeps its own language and sky.
- **Choice screen:** when the phone and the cloud copy both have a log and do not share a history (or another phone copied in the meantime), NapTap shows each side's entry count and latest entry date. The parent chooses "keep this phone's log" (replaces the cloud copy) or "restore the cloud copy" (replaces this phone's log), each after a confirm. Nothing is merged.
- **Another account:** signing in to a different account unlinks the phone. It is then treated as a first sign-in: if the phone has a log, nothing is copied until the parent answers the confirm; an empty phone is linked at once.
- **Sign out:** stops copying and keeps the log on the phone. If changes are waiting, the parent is warned first.
- **Delete account:** after a confirm, removes the account and its cloud copy. The log on the phone stays.

### 2.13 Assistant inbox (optional)

Only on `/sky`, inside the cloud copy group on Conta, and only in builds made with `NEXT_PUBLIC_ASSISTANT_INBOX=1` as well as `NEXT_PUBLIC_CLOUD_BACKUP=1` (off by default). A parent who is not signed in sees no change, and a signed-in parent who never makes a key sees only an "Assistente" group on Conta (a short hint and "Criar chave do assistente"); either way the data on disk is the same as before. The phone stays the only writer of the log: the assistant only queues proposed entries, and the phone adds them through the same Save as a tap (ADR 0002).

- **Assistant key:** signed in, the parent taps "Criar chave do assistente". The key is shown once, with a copy button (it stays on screen if the parent leaves Conta and comes back, until "Já guardei a chave"; reloading the app loses it), and then only "O assistente tem uma chave, criada a …" with "Criar nova chave" (a confirm, since the old key stops working) and "Revogar" (a confirm). There is at most one key per account. The key can only queue entries: it cannot read the log or the cloud copy, sign out or delete the account.
- **What the assistant sends:** up to 20 entries per message, each a sleep, a feed with its side runs, a medicine dose, a diaper change, a health note, or a custom entry whose event type already exists on the phone. Times carry an offset (an entry with no offset, or more than five minutes ahead of the clock, is refused), notes are at most 3 000 characters, and a pause is never sent. A message of the same ids again changes nothing. A key can queue at most 6 messages and 20 new entries an hour.
- **When the phone adds them:** only a linked phone, when the app opens, comes back to the foreground or comes back online, and about once a minute while it is open and visible. It is never part of logging a tap, and a failed Save while adding them does not show the save-failed notice: the entries stay queued and the next pull tries again. The one tap that adds entries is **Adicionar** on a batch over ten (below). Two tabs do not add the same entry twice.
- **The toast:** after a pull that added or left out something, a short line above the tab bar names what landed ("Amamentação, 13:45–14:00 · Sono, 14:00–…") with **Desfazer** for about eight seconds, or says nothing was added and why. **Desfazer** removes those entries through the same delete as the edit page, and they do not come back. A wrong row afterwards is edited or removed from its edit page.
- **Not added:** an id the log already has; an entry that overlaps one of the same kind (an instant within two minutes with the same diaper condition, medicine name, health title or custom type counts as the same); any sleep, feed or timed custom entry while one of that kind is running (the running one is never stopped); a custom type this phone does not have (no type is created). An entry more than five minutes ahead of the phone's clock is not added and not left out either: it stays queued, with nothing shown, until the clock catches up.
- **More than ten in one message:** waits on Conta, "Adicionar N entradas do assistente?" with **Adicionar** or **Descartar**. A later, smaller message is not held behind it.
- **Signed in, not linked:** Conta says how many entries are waiting. Nothing is added until the phone is linked: after the parent answers Copiar, Restaurar, Manter or Começar vazio, or at once when both sides are empty or the cloud copy is already this phone's log (section 2.12).
- **Copy and restore:** added entries are copied like any other change. The server only forgets an added entry once the cloud copy holds it, so a Restore applies the ones still waiting onto the restored log. The exception is an entry the parent undid or deleted first: that is told to the server at once as discarded, and does not come back.
- **Recent list:** Conta lists the last 20 outcomes of the last 7 days (added, not added with why, undone, expired), with the phrase the assistant heard.
- **Delete account:** removes the assistant key, the waiting entries and their bookkeeping with the account. The log on the phone, including entries already added, stays.

## 3. Legacy NapTap (`/legacy`): functional behaviour

Kept unchanged for parents who used the earlier version. English only.

- **Activities:**
  - Sleep, with nap or night inferred from the hour: night from 19:00 to 05:59.
  - Breastfeeding (left, right, or both, without side runs).
  - Bottle, with what was in it, an amount, and a unit (ml, oz, or other).
  - Solid meals.
- **One-tap logging:** a "+" sheet with Woke, Nap / End nap, Bedtime / End night, Bottle / End bottle, Breast / End breast, and Solids.
- **Home:**
  - A 24-hour clock with sleep arcs and event markers.
  - A centre status: "Nap in progress", "Awake · Up since 14:05", or "2nd nap in 35m · Around 16:40". The estimate comes from an age-based wake-window table (45 min under 1 month, up to 5 h past 18 months).
  - Quick start and end buttons.
- **Log tab:** entries grouped by day, with "Live" badges on running items.
- **Stats tab:** sleep today, feeds today, naps today, time since last feed, and last wake time.
- **Editing:**
  - A review sheet, an edit dialog, and a "Remove this from the log?" confirmation.
  - Clear error messages ("The end is before the start.", "Another sleep is still open. End that one first.").
- **Storage:** `naptap.v1`. Bad rows are dropped, and an unreadable save starts empty.

---

## User Stories (implemented)

### Getting started

1. As a new parent, I want to open the app without signing up, so that I can start logging immediately.
2. As a Portuguese-speaking parent, I want the app in Portuguese from the first visit, so that I don't hunt for a setting.
3. As an English-speaking parent, I want to switch to English once and have it remembered, so that every visit is in my language.
4. As a parent, I want to enter my baby's name and birth date, so that the app shows the baby's age.
5. As a parent, I want a future birth date to be ignored, so that a typo can't corrupt the age.
6. As a parent who hasn't set a birth date, I want a visible "Definir nascimento" prompt, so that I know age is missing.
7. As a parent who used the old NapTap on this phone, I want to be told my old log still exists and how to open it, so that I don't think my history vanished.
8. As a parent, I want to dismiss that banner for good, so that it doesn't nag me.

### Sleep

9. As a parent, I want to start a sleep with Iniciar, so that the app times it for me.
10. As a parent, I want to see the live duration of a running sleep, so that I know how long the baby has slept.
11. As a parent, I want to stop a sleep with Parar, so that the end time is exact.
12. As a parent, I want to correct the start time of a sleep, so that a late tap doesn't distort the record.
13. As a parent, I want to correct the end time of a finished sleep, so that I can fix a forgotten stop.
14. As a parent, I want impossible times (in the future, or the end before the start) rejected, so that the log stays believable.
15. As a parent, I want to record a sleep that already happened by entering when it started and ended, so that I don't have to start a timer and then rewrite both times.
16. As a parent, I want an impossible past sleep (a missing time, a future time, or an end before the start) to stay on the form with an explanation, so that I can correct it.
17. As a parent, I want to add a note to a sleep, so that I can remember context ("fell asleep in the car").
18. As a parent, I want to confirm before a sleep is deleted, and to keep it if I change my mind, so that a stray tap doesn't erase the record.
19. As a parent, I want naps and night sleeps marked with sun and moon icons, so that I can tell them apart in the list.

### Breastfeeding

20. As a breastfeeding parent, I want to start on the left or right side with one button, so that the side is recorded from the start.
21. As a parent, I want switching sides to pause one side and start the other in the same session, so that one feed stays one entry.
22. As a parent, I want to pause both sides without ending the feed, so that burping doesn't split the session.
23. As a parent, I want to stop an open breast session from the home list with **Parar**, so that I can end a feed with one hand. Resume/switch sides stays in the breast logger.
24. As a parent, I want completed feeds to show the time on each side, so that I know how the feed was split.
25. As a parent, I want the last side used shown next to "time since last feed", so that I know which side to offer next.
26. As a parent, I want to adjust the pause of a finished feed, so that the session end matches reality.

### Medicine, diaper, and health

27. As a parent, I want to log a medicine with name, amount, and unit (drops or ml), so that I have an accurate dosing record.
28. As a parent, I want medicine amounts outside 0–10 000 rejected, so that a typo doesn't become a dangerous record.
29. As a parent, I want to log a diaper as wet, dirty, or both, so that I can track output.
30. As a parent, I want to log a health entry with a title, such as "Consulta", so that appointments and symptoms sit alongside sleep and feeds.
31. As a parent, I want to back-date instant entries with the time field, so that I can log something after the fact.
32. As a parent, I want a future time on an instant entry replaced with now, so that a slip can't create a future entry.
33. As a parent, I want an incomplete form to stay open on Guardar, so that I don't lose what I typed.

### Custom event types

34. As a parent, I want to add a custom type (name, icon, timer or instant) from Home, so that I can log things beyond the five built-ins.
35. As a parent, I want at most twelve custom types, so that the home row stays usable.
36. As a parent, I want duplicate type names rejected, so that two circles don't mean the same thing.
37. As a parent, I want removing a type to remove its logged entries after I confirm, so that orphans don't clutter the log.
38. As a parent, I want a timed custom type to behave like a small timer (start/stop, one open per type), so that I can track duration without a sleep logger.
39. As a parent, I want custom types on the timeline filter and home summary like the built-ins, so that I can focus on one kind of care.

### Seeing the day

40. As a parent, I want each built-in activity circle to show how long ago it last happened (custom type circles show only the type name), so that I can answer "when did the baby last eat?" quickly.
41. As a parent, I want running sessions to show their live duration on the circles, so that I can see what's in progress.
42. As a parent, I want a 24-hour strip of the day with sleep bars and entry marks, so that I can see the day's shape.
43. As a parent, I want a now line on today's strip, so that I know where we are in the day.
44. As a parent, I want sleeps that cross midnight split correctly across both days, so that each day's total is right.
45. As a parent, I want to page back to previous days with the arrows or by swiping, so that I can review yesterday.
46. As a parent, I want to jump back to today by tapping the date, so that I'm never lost in history.
47. As a parent, I want daily counts and totals per activity, including time per breast side, so that I can report numbers to the paediatrician.
48. As a parent, I want to filter the day by one or more activities, so that I can focus on, say, only feeds.
49. As a parent, I want running sessions at the top of the list, so that I can find them at once.
50. As a parent, I want to tap any entry to open and edit it, so that corrections are easy.

### History

51. As a parent, I want a timeline of past days, newest first, so that I can compare days.
52. As a parent, I want to filter the timeline by activity, so that I can see, for example, only medicine across days.
53. As a parent, I want to jump to a specific date, so that I can find a particular day quickly.
54. As a parent, I want empty days skipped, so that the timeline stays compact.

### Trust and safety

55. As a parent, I want my log to survive a page reload, so that closing the browser doesn't erase anything.
56. As a parent, I want to be told when a save failed, and the change not applied, so that I never believe something was saved when it wasn't.
57. As a parent, I want a failed delete to keep the entry and the confirm dialog, and to show the save notice, so that I can tell the removal did not happen.
58. As a parent, I want an unreadable saved log reset with an explanation, so that the app keeps working instead of crashing.
59. As a parent, I want to be asked whether to discard or save when I leave a form with changes, so that I don't lose edits by accident.
60. As a parent, I want Back to close the topmost confirm (delete or remove first, then an already-open discard) and leave me on the logger, so that I can change my mind without tapping a dialog button.
61. As a parent, I want a running timer to keep running when I close its screen, so that navigating never stops a sleep or a feed.
62. As a parent who still uses the old app, I want Daybook never to change my old log, so that both histories stay intact.

---

## Implementation Decisions (as built)

### Stack

- **Framework:** Next.js 16.3.6 (App Router) with React 19.2 and TypeScript.
- **Styling and components:** Tailwind CSS 4, with shadcn/ui components on Base UI and `lucide-react` icons.
- **Theme:** the whole app uses the dark theme. Fonts are Geist Sans and Geist Mono.
- **Dev server:** `0.0.0.0:43123`, so the app can be tested on a phone over the local network.
- **Installed but unused:** `sonner` (toasts) and `next-themes`. Neither is mounted in Daybook.

### Daybook architecture

The code is split into layers; upper layers call into lower ones (types → log/view/storage → screens):

1. **Types:** the state is `{ locale, baby, eventTypes, entries }`. Entries are a union of the five built-ins, plus **custom** (instant or timer, tied to an `eventType` id). Breastfeeding holds a list of side runs.
2. **Time and copy:**
   - Hand-written formatters for clock times, durations (`1h 19min`, `7min 10 s`, English `7min 10 sec`), "ago" labels, age, week of life, and date lines in both languages.
   - A typed message catalog keyed by message id, with pt and en versions.
3. **Log commands:** pure functions that take the state and return the next state. They cover start/stop sleep, create a completed sleep, start side, continue side, pause breast, save timed, create/update instant, **add/remove event types**, **start/stop/save custom timers**, **create/update custom instant**, delete, save baby, and set locale.
   - Invalid input returns the **same** state object, which tells the caller "nothing changed".
4. **View derivations:** pure functions that turn the state and the current time into everything the screens show. They cover circle labels, home rows, day summary, day strip, timeline days, the day range, and filters. Screens render these results and do no time maths themselves.
5. **Storage:**
   - **Loading:** parses the saved JSON defensively. Rows with unknown kinds, duplicate ids, invalid times, an end before the start, or more than one running side are dropped. A missing language is read as `pt`.
   - **Saving:** returns true or false instead of throwing. A new save is `version: 1`, `locale`, `baby`, `eventTypes`, and `entries`. It does not include `seed`.
   - **Older files:** a document that still has `seed` (including `isaac-2026-09-28`) still loads. The sample day is available to tests. Development builds can load it from Account or from `?sample` (after a confirm when the log already has data). Production builds do not load it into the parent's log.
6. **Commit after write:** a change is applied to memory only if the write succeeds. A failed write keeps the previous state and raises the save-error flag. A command that changes nothing doesn't write at all, and it does not clear an existing save-error flag. Only a successful write clears it.
7. **Store:**
   - A single in-memory snapshot, exposed through React's external-store hook.
   - Before the browser loads, the snapshot is empty and marked not ready, so the server render is blank and can't mismatch.
   - The current time ticks every second, so all live durations update together.
8. **Screens:**
   - The shell holds the tab state, the open logger, the open entry, the timeline filter and day, and the baby dialog.
   - Loggers slide in and out with a 200 ms close animation.
   - Delete and discard are dialogs. The controls that used to do nothing (search, notifications, comments, download, group, attachments, plus, Statistics, and Development) are not rendered.

### Key product rules encoded in code

- At most one open sleep, and at most one open breastfeeding session with at most one running side. At most one **open custom timer per event type**; several timed types may be open at once.
- A finished sleep can be stored from a start and an end that are both at or before now, with the end not before the start, and only when no sleep is already open. That entry's note is empty.
- An existing entry is removed only after the parent confirms and the write succeeds.
- Durations are measured from timestamps, never counted up in a timer, so a reload or a sleeping phone doesn't lose time.
- Breastfeeding duration excludes pauses. A session ends at its last run's end, adjusted by the edited pause and capped at the current time.
- Sleeps crossing midnight are split per local day on strips, and counted on each day they touch in the list and the summary.
- The prediction card never shows a clock time or a countdown. This was a deliberate choice to avoid false precision. Legacy NapTap does show "Around 16:40".
- First visit in Portuguese regardless of the browser language.
- Daybook and Legacy never read or write each other's data. The only exception: Daybook reads the legacy key to decide whether to show the banner.

### Routing and metadata

- Daybook sits at the root via a route group with its own metadata. Legacy has its own layout and metadata.
- Redirects for `/daybook…` are declared in one shared module, which both the Next config and the tests use.

---

## Testing Decisions (as built)

- **Runner:** Vitest with happy-dom (`npm run test`). CI on GitHub Actions (Node 22) runs `lint`, `typecheck` (Next route types plus `tsc --noEmit`), and `test` on every pull request and every push to `main`.
- **What the tests check:** behaviour through public functions and rendered screens, with user-visible strings and log contents as the assertions.
- **Coverage on `main` (test cases per area):**

| Area | Tests |
| --- | --- |
| Log commands (sleep, breast, instant, custom types, baby, locale) | 50 |
| View derivations (labels, rows, summary, strips, timeline, filters) | 49 |
| Time and date formatting | 14 |
| Catalog completeness and copy rules | 12 |
| Storage parsing, failures, isolation from the legacy key, and the omitted seed | 20 |
| Commit after write | 4 |
| Logger close (topmost confirm, then discard, then close; follow-up only after a successful save) | 6 |
| Store | 6 |
| Legacy banner rules | 6 |
| Screens: render (pt and en strings, notices) | 18 + 16 |
| Screens: clicks (loggers, back, trash, discard, day paging, filters, custom) | 50 |
| Current-screen corrections (labels, delete, past sleep, removed controls) | 25 |
| Legacy NapTap logic and clock (`src/lib`) | 10 + 9 |
| Dev sample guard | 2 |

- **Specific rules pinned by tests:**
  - The prediction card has no clock time.
  - Tapping the sleep circle opens the logger and does not add an entry.
  - Daybook never writes `naptap.v1`.
  - A sleep crossing midnight is split per day.
  - A breast session crossing midnight appears on the start day's strip only but still overlaps both days in the home list.
  - Medicine amounts that are `NaN`, 0, negative, or above 10 000 are rejected.
  - The medicine name field reads "Nome" / "Name", not "Grupo" / "Group".
  - A finished sleep has no pause row. A paused breast session still has an editable one.
  - New saves omit `seed`. A file that still has the sample seed still loads.
  - Delete asks "Remover este registo?" / "Remove this from the log?" before it removes anything.
  - Guardar on the idle sleep screen stores a 10:00–11:00 sleep and rejects an end before the start or a future end.
  - The home nav is Início, Linha de tempo, and Conta. Circle captions use `text-sm`.
- **Not covered:** end-to-end browser tests on a real device, and visual regression tests.

---

## Out of Scope (what the product does not do today)

- Syncing or sharing between phones or parents, or merging logs. The optional cloud copy (section 2.12) is one backup per account, written by one phone at a time.
- Recording or transcribing a voice note, or an assistant that reads the log. The optional assistant inbox (section 2.13) only accepts entries an outside assistant has already turned into entries.
- More than one child.
- Bottle feeds and solid meals in Daybook (they exist only in Legacy).
- Pumping, growth (weight, height, head), temperature as a number, milestones, or vaccines. There is no Development screen, and that tab is not in the navigation.
- Statistics or charts across days. There is no Statistics screen, and that tab is not in the navigation.
- Sleep predictions with times, reminders, or push notifications.
- Export, download, printing, or sharing a report.
- Search, comments on entries, groups, and photo or file attachments. Those controls are not on screen.
- Undo after a confirmed delete.
- Moving the legacy log into Daybook.
- A light theme or automatic night mode.
- Installing as a PWA, or working offline beyond what the browser caches.

---

## Further Notes

### Known quirks and gaps found while reading the code

- **Logging is still not one tap:**
  - A diaper takes three taps: open, choose, and Guardar.
  - Starting a live sleep takes two: open and Iniciar.
  - A past sleep takes open, both times, and Guardar. That form has no note field, so the saved note is empty.
  - Legacy's "+" sheet starts or ends things in one tap.
- **No undo after Remover.** The confirm dialog can be dismissed with Manter, and Back closes it first, but a successful delete cannot be undone.
- **Small nav labels:** the bottom-bar labels are 10 px. The circle captions, which answer "when did this last happen", are 14 px.
- **Unused catalog keys:** Statistics, Development, Group, and Attachments remain in the message catalog and are not shown.
- **Sample day:** a sample day for Isaac exists in the code and in the tests. Development builds can load it from Account or `?sample`. Production builds do not. New saves do not carry its `seed` identifier.

### Glossary

Canonical vocabulary for Daybook at `/` is in **`GLOSSARY.md`** at the repo root (built-ins, custom event types, screens, and notices). This PRD uses the same terms in prose.

| Term | Meaning (short) |
| --- | --- |
| Entry | One saved row: built-in kind or **custom** (see `GLOSSARY.md`) |
| Event type | Parent-defined type for custom entries (not one of the five built-ins) |
| Open / running | Timer entry with no end yet (sleep, breast, or timed custom per type) |
| Commit after write | A change is applied on screen only after it is saved on the phone |

### References

- `README.md` on `main`: routes, storage keys, and scripts.
- `.specs/features/daybook/tasks.md`: the 22 build tasks, the test matrix, and the verifier fixes (F1–F5) that shaped the rules above.
- `.specs/features/daybook-current/plan.md`: the corrections in pull request #6 (medicine label, sleep pause row, seed, delete confirmation, past sleep, circle captions, and the removed controls).
- The remote branch `design/daybook-looks` contains an earlier visual study, "Same jobs, five looks".
- `daybook-redesign.md` in this folder contains the proposed redesign based on design rounds 1 and 2.
