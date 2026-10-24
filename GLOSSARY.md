# Daybook

The baby-care log at `/` on NapTap: one phone, Portuguese or English, with an optional account for a **cloud copy**. Parents use **Home**, **Timeline**, and **Account**, open **loggers** to record or edit, and everything lives in the **Daybook log** on this device.

## Navigation

| Term | Definition |
| --- | --- |
| **Bottom navigation** | Início (Home), Linha de tempo (Timeline), Conta (Account). Hidden while a logger is open. |
| **Home** | Header (baby avatar and name), activity circles, day selector, day strip, sleep-predictions card, age and day summary, entry list for the selected day. |
| **Timeline** | One 24-hour strip per day, newest first; optional filter to one built-in or custom type at a time. |
| **Account** | Language choice (Portuguese or English). In development builds only, a control can load a sample day. Baby details are edited via the header or age line. On `/sky`, Conta also holds the **Cloud copy** group (see “The cloud copy”), shown only in builds with `NEXT_PUBLIC_CLOUD_BACKUP=1`, and inside it the **Assistant** group (see “The assistant inbox”), shown only when `NEXT_PUBLIC_ASSISTANT_INBOX=1` too. |
| **Baby dialog** | Name and birth date, from the header avatar or “set birth date” on Home. |
| **Logger** | Full-screen sheet to log or edit a built-in activity, a custom type, or define a **new event type** (name, icon, timer or instant). Saving a new type closes the sheet. |
| **Sky** | Redesign at `/sky`: bottom navigation **Hoje** (Today), **Dia**, **Conta** (opens on Hoje). Inside Dia a small round button beside the baby's avatar (and, on Semana, beside the date) switches between the day journal (**Diário**, so it never shares a name with the Dia tab), and the multi-day **Timeline** (**Semana**); Dia remembers the view while the parent visits another tab, and opens scrolled to now (today) or to the first entry (other days). **Conta** lists the baby (name and age; tapping it, or the avatar, opens a Sky sheet with the name and birth date, which cannot be a future date), then the language, then the sky (its hint says the sky changes with the hour only for **Pela hora do dia**; a pinned sky says it stays put). **Início** logs from its circles: **Sono**, **Amamentação** and **Fralda** lead them and each opens a panel under the row, whose buttons start or stop a sleep, start or end a feed, or log a diaper condition; **Remédio** opens a confirm panel for the latest dose, and **Saúde** one for the latest health note (**Registar de novo** repeats its title, **Outro evento** opens the empty form; with no note yet the circle opens the form). The Sono and Amamentação panels lead with when the last one ended (**Último sono há 1h 30min**, **Última amamentação · D há 40min**, the side being the one the feed ended on); with none yet they show no such line. A custom type behaves the same way: a timed one opens an Iniciar/Parar panel that says when it last ended; an instant one with an earlier entry opens a panel with when it last happened, **Registar de novo** and **Outro evento** (with none yet, its circle opens the form). Their full forms live in Dia's add sheet. There is no state card between the arc and the circles: the typical time awake for the baby's age is the pale band on the arc (a screen reader gets it as a sentence), and while the birth date is missing the age line under the name reads **Definir nascimento** and opens the baby sheet. While a timer runs, the big number on Início and the edit page show whole minutes (**<1min** before the first), while Início's recent rows and Dia's live card count seconds like the classic list (**12min 7 s**); a running sleep or amamentação row also carries a round stop button (**Acordou** / **Terminar**) beside its open button. Only the state (**A dormir**, **Acordado**) is a live region, so the counting seconds are never announced. Tapping an existing entry opens the **Sky edit page** (Sky-styled form with back, remove, and Guardar). Starting a new entry (the circles, **Mais detalhes**, Dia's add sheet) opens the same page in create mode: timers show **Iniciar** first, instants open empty. Defining a **new event type** (**Novo tipo**, a plus circle apart from the loggers) opens a Sky event-type page too, with the name, icon and timer choice and the list of existing types to remove. **Home** at `/` is unchanged and keeps the classic logger for **Novo** (circles open loggers without creating entries until Iniciar or Guardar). |

## Home layout

| Term | Definition |
| --- | --- |
| **Activity circle** | Opens a logger without creating an entry. Built-ins show live duration or “time since last”; custom types show only the type name. |
| **Add event type** | Dashed **Novo** circle: define a new type (≤12 types, unique names ≤40 characters). |
| **Day selector** | Previous / date line (tap for today) / next. From first entry’s day through today. Swipe the strip (>40px) or arrow keys when focused to change day. |
| **Day strip** | 24-hour bar: sleep bars split at midnight; timed-custom spans on each day they touch; **breastfeeding only on the session start day**; instant entries as points; “now” line on today only. |
| **Sleep predictions card** | Fixed copy on Home—no clock time or countdown. |
| **Day summary** | Age or birth-date prompt; count chips; expandable totals (including per-breast and custom types when present). |
| **Home activity filter** | With birth date set: tap chips or summary lines to filter list and strip (multi-select; none selected = all). No birth date → no filter chips. |
| **Entry list** | Entries that **overlap** the selected day (breast overlap ≠ strip rules). Open timers first, then completed, newest start first. Inline **Parar** on open sleep and breast only (breast **Parar** ends the session). No inline stop for open custom timers. Sun or moon on every sleep row, open or finished, from its start: sun at 07:00–18:59 local, moon otherwise. |

## Timeline layout

| Term | Definition |
| --- | --- |
| **Timeline filter** | One built-in or custom type at a time; clear control resets to all. Other kinds fade on strips. |
| **Pinned day** | Date picker limits the day list to that day and earlier days in range. |

## The Daybook log

| Term | Definition |
| --- | --- |
| **Daybook log** | Language, baby profile, event types, and all entries on this phone. |
| **Entry** | One saved row: sleep, breast, medicine, diaper, health, or **custom** (linked to an event type). |
| **Note** | Optional text on an entry, trimmed, max 3 000 characters. |
| **Save** | Persist the log on this phone. On failure, UI keeps prior data and shows the save-failed notice. Still means written on this phone: it never means “uploaded” or “copied”, and never waits for the cloud copy. |

## The cloud copy

Optional, on `/sky` only. The phone stays the source of truth; the server keeps one snapshot per account and never merges (ADR 0001).

| Term | Definition |
| --- | --- |
| **Cloud copy** (Cópia na nuvem) | One backup of the baby profile, event types and entries, kept for an account. Language and sky are not in it. User-facing text says “cloud copy”, never “database” or “sync”. |
| **Sign in** (Entrar) | Optional. Email link, no password. Signing in alone uploads nothing; a phone is linked by the parent's answer, except where nothing is at stake (see **Linked phone**). |
| **Linked phone** | A phone that has answered the first confirm (Copy, Start empty, Restore, or Keep) for an account, or that needed none: an empty phone with no cloud copy, or a phone whose log already equals the cloud copy, is linked at once. Only a linked phone copies its log. Signing in to another account unlinks it. |
| **Waiting** | The log has changes the cloud copy does not have yet. Shown as a quiet line on Conta (“Alterações por copiar” / “Changes waiting”), never a toast. Changing the language does not make the log waiting. |
| **Restore** | Replace this phone's baby profile, event types and entries with the cloud copy. The phone keeps its own language and sky. Needs a confirm when the phone already has a log. |
| **Start empty** | The answer to “Copy this phone's log?” that removes the log from this phone (after a confirm) and links the phone with an empty log, so the next Save is what gets copied. |
| **Choice screen** | Shown when the phone and the cloud copy both have a log and do not share a history, or another phone copied in the meantime. Lists each side's entry count and latest entry date. The parent keeps this phone's log or restores the cloud copy, each after a confirm. |
| **Sign out** | Stops copying. The log stays on the phone; a warning shows first if changes are waiting. |
| **Delete account** | After a confirm, removes the account and its cloud copy. The log on the phone stays. |

## The assistant inbox

Optional, on `/sky` only, inside the cloud copy group. An outside assistant proposes entries; the phone still writes the log and the server still never merges (ADR 0002). User-facing text says “entradas do assistente” / “entries from the assistant”, never “inbox”, “database” or “sync”.

| Term | Definition |
| --- | --- |
| **Assistant** (Assistente) | An outside program the parent trusts, such as a personal bot that turns a voice note into entries. It holds the **assistant key** and can only queue **proposed entries**. It cannot read the log, the cloud copy or what became of an entry. |
| **Assistant key** (Chave do assistente) | One secret per account, made on Conta while signed in. Shown once, when it is made (it stays on screen if the parent leaves Conta and returns, until “Já guardei a chave”). Afterwards Conta says that a key exists and when it was made, with **Criar nova chave** / **Create a new key** (after a confirm, since the old key stops working) and **Revogar** / **Revoke**. It is not the sign-in session: it cannot sign out, delete the account or touch the cloud copy. |
| **Proposed entry** | One entry the assistant sends, with the Daybook's own kinds and absolute times (Europe/Lisbon is how the assistant reads spoken times). A custom entry is only added when its event type already exists on the phone. “Queued” is all the assistant is told: the entry is in the log only once the phone adds it, which a linked phone does when the app opens, comes back to the foreground or online, about once a minute while it is open and visible, or when the parent taps **Adicionar** on a batch over ten. |
| **Batch** | The entries of one message from the assistant. More than ten in one batch wait on Conta (“Adicionar N entradas do assistente?”, **Adicionar** or **Descartar**); ten or fewer are added at once. |
| **Added / Not added** | What the phone does with a proposed entry: add it to the log through Save, or leave it out. Left out when the log already has it, it overlaps an entry of the same kind (two minutes for an instant with the same condition, name or type), a sleep or feed is already running, or the event type is missing. Never edits, stops or deletes an existing entry. |
| **Assistant toast** | The short line after the phone adds or leaves out entries from the assistant: what was added (“Amamentação, 13:45–14:00”) with **Desfazer** for about eight seconds, or that nothing was added and why. The one exception to the no-toast rule for new rows, because the row did not come from a tap on this phone. |
| **Recent assistant entries** | The last 20 outcomes (added, not added, undone, expired) for 7 days, listed on Conta with the phrase the assistant heard. Kept on this phone. |
| **Waiting for the phone** | Entries queued that the phone has not added yet: while it is signed in but not linked (Conta says how many), a batch over ten (Conta asks), or an entry more than five minutes ahead of the phone's clock (nothing is shown; it is added once the clock catches up). An entry nobody adds in 7 days expires. |

## What parents log

| Term | Definition |
| --- | --- |
| **Built-in activity** | Sleep, breastfeeding, medicine, diaper, or health—fixed kinds with their own circles and loggers. |
| **Event type** | Parent-defined kind (e.g. bottle): name, icon, timer or instant. Removing a type deletes its custom entries (after confirm). |
| **Custom entry** | Entry tied to one event type (instant or timer). |
| **Timer entry** | Sleep, breast session, or timed custom: start + end; no end = **open**. |
| **Instant entry** | Medicine, diaper, health, or instant custom: one point in time. |
| **Open entry** | Timer with no end yet. ≤1 open sleep and ≤1 open breast globally; ≤1 open timer **per** custom type (several timed types may be open together). |
| **Past sleep** | Finished sleep from start/end on idle sleep screen without live timer; note is empty. |

## Sleep and breastfeeding

| Term | Definition |
| --- | --- |
| **Sleep** | Timer entry for one sleep period. |
| **Breastfeeding session** | One breast timer entry from first side start through completion (one or more side runs). |
| **Side run** | One continuous left or right stint inside a session. |
| **Pause** | Gap between side runs; not in session duration; editable on breast logger when no side runs. |
| **Sleep pause** | The time a stopped sleep stood stopped before **Retomar** reopened it (the Sky edit page). Stored as `pausedMs`, shown and editable as **Pausa** on a sleep (also while it runs, never longer than the sleep), and left out of its duration and the day's sleep total; the bar still spans start to end. Across midnight each day takes a share of it in proportion to the time the sleep spent on that day, since a pause has no place of its own. On an amamentação the pause is the gap between side runs, kept the same way after **Retomar**. A timed custom entry reopened with **Retomar** has no pause; the time it stood stopped stays in its length. |
| **Side** | Left or right (E/D in Portuguese, L/R in English). |

## Medicine, diaper, and health

| Term | Definition |
| --- | --- |
| **Medicine dose** | Instant: name (≤80 chars), amount above 0 and up to 10 000, unit drops or ml. Classic loggers label the amount **Montante** / **Amount** (`card.amount`); the Sky edit page uses **Dose** (`sky.medicine.amount`). The Portuguese name of the kind is **Remédio** everywhere (circle, Dia's add sheet, edit page title), never Medicamentos; English is **Medicine**. |
| **Diaper change** | Instant: wet, dirty, or both. |
| **Health note** | Instant: title ≤80 characters. |

## Baby and language

| Term | Definition |
| --- | --- |
| **Baby profile** | Optional name (≤80 characters) and birth date for header and age line. |
| **Week of life** | On age line when birth date is set (with months/days). |
| **Locale** | `pt` (default first visit) or `en`; copy and date labels from the app catalog. |

## Time

| Term | Definition |
| --- | --- |
| **Calendar day** | Local date. Entries appear on every day they overlap (including sleep across midnight). |
| **Selected day** | Day Home is showing; strip, summary, and list follow it. |
| **Overlap** | Entry counts on a day if any part of its range (or instant time) falls there; open timers use “now” until stopped. |

## Confirmations and notices

| Term | Definition |
| --- | --- |
| **Discard changes dialog** | Unsaved logger edits: discard or save. Header Back stays above the dimmer and closes the topmost confirm (delete/remove first, then an open discard). |
| **Delete entry dialog** | Before removing an entry: keep or remove. Failed save keeps entry and dialog open. |
| **Remove event type dialog** | Before removing a type and its custom entries: keep or remove. Failed save keeps type and dialog open. |
| **Recovered log notice** | Unreadable save cleared; empty log saved on this phone. |
| **Save failed notice** | Write failed; change not applied. A failed Save while the phone adds entries from the assistant does not show it (they stay queued and the next pull tries again); the parent's own **Desfazer** on the assistant toast does. |
| **Legacy hint banner** | When old NapTap log exists and Daybook is empty: link to legacy or dismiss (once). Not part of the Daybook log. |

## Word choice (agents)

Use the **Term** column in this file in issues, specs, and UI copy. Do not substitute:

- **Entry** — not “event” for a stored row; not “activity” as a noun for one row
- **Event type** — not for the five built-ins
- **Built-in activity** — not “event type”
- **Daybook** / **Daybook log** — not “database”, “sync”, or “commit” in user-facing text
- **Save** — not “persist” or “upload”
- **Entries from the assistant** — not “inbox” in user-facing text; “inbox” is the implementation name (`/api/inbox`)
- **Logger** — not “modal” or “form route”
- **Locale `pt` / `en`** — not “pt-PT” as a code label unless documenting storage literally
