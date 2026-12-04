# NapTap

The baby-care log at `/` on NapTap: one phone, Portuguese or English, with an optional account for a **cloud copy**. Parents use **Hoje**, **Dia**, **Rotina** and **Conta**, open **loggers** to record or edit, and everything lives in the **log** on this device. (`/sky` redirects to `/`; the old classic app and Legacy NapTap no longer exist, and their URLs are 404.)

## Navigation

| Term | Definition |
| --- | --- |
| **Bottom navigation** | **Hoje** (Today), **Dia**, **Rotina** (Routine), **Conta** (opens on Hoje). Hidden while a logger is open. |
| **Timeline** | One 24-hour strip per day, newest first (**Semana** inside Dia); optional filter to one built-in or custom type at a time. |
| **Account** | **Conta**: the baby, the language and the sky. Builds with the cloud copy add the **Cloud copy** group; builds that also have the assistant inbox add the **Assistant** group inside it. |
| **Baby sheet** | Name and birth date, from the header avatar, the baby row on Conta, or **Definir nascimento** on Início. |
| **Logger** | The page to log or edit a built-in activity, a custom type, or define a **new event type** (name, icon, colour, timer or instant). Saving a new type closes the page. |
| **Hoje** / **Início** | The first tab (`today/`): the sky arc with the baby's wake window, and the **activity circles** that log with one tap or open a panel. |
| **Dia** | The second tab (`day/`). A round switch (beside the avatar on Diário, beside the date on Semana) flips between the day journal, **Diário** (so it never shares a name with the Dia tab), and the multi-day **Timeline** (**Semana**). Dia keeps its view while the parent visits another tab. |
| **Rotina** | The third tab (`routine/`): the **sleep routine** for the baby's age and for every age, and notes from the same reference. |
| **Conta** | See **Account** (`account/`). |
| **Edit page** | The logger page for one entry (`logger/`), existing or new: back, remove and **Guardar**. |
| **Event type page** | The logger page for a type (`event-type/`): **Novo tipo** opens it empty, a type in its list opens **Editar tipo de evento**. |
| **Sky** | The app's background, which follows the hour (**Pela hora do dia**) unless the parent pins one on Conta. |

## Início, Dia and Semana

| Term | Definition |
| --- | --- |
| **Activity circle** | Opens a panel under the row. **Remédio**, **Saúde** and an instant custom type open the form instead while they have nothing to repeat. Built-ins show live duration or “time since last”; custom types show only the type name. |
| **Add event type** | **Novo tipo**, a plus circle apart from the loggers: define a new type (≤12 types, unique names ≤40 characters). |
| **Day strip** | 24-hour bar: sleep bars split at midnight; timed-custom spans on each day they touch; **breastfeeding only on the session start day**; instant entries as points; “now” line on today only. |
| **Timeline filter** | One built-in or custom type at a time; clear control resets to all. Other kinds fade on strips. |
| **Pinned day** | Date picker limits the day list to that day and earlier days in range. |
| **Day summary** | The figures over Diário for the selected day: the whole day's sleep (naps and night, cut at midnight), the naps (how many and how long), **Sono noturno** (how many and how long), feeds and diapers. |
| **Night before** (Sono noturno on Dia) | The night sleeps (as **Nap / night sleep** reads them: the parent's pick, or the start hour) between the end of the last nap that started the day before and the start of the selected day's first nap, each counted whole. No clock window cuts them; where a day has no nap, its calendar edge bounds it. |

## The log

| Term | Definition |
| --- | --- |
| **Log** | Language, baby profile, event types, and all entries on this phone. |
| **Entry** | One saved row: sleep, breast, medicine, diaper, health, or **custom** (linked to an event type). |
| **Note** | Optional text on an entry, trimmed, max 3 000 characters. |
| **Save** | Persist the log on this phone. On failure, UI keeps prior data and shows the save-failed notice. Still means written on this phone: it never means “uploaded” or “copied”, and never waits for the cloud copy. |

## The cloud copy

Optional. The phone stays the source of truth; the server keeps one snapshot per account and never merges (ADR 0001).

| Term | Definition |
| --- | --- |
| **Cloud copy** (Cópia na nuvem) | One backup of the event types, the entries and the **sleep routine** figures the parent changed, kept for an account. Language, sky and the baby profile are not in it (ADR 0008). User-facing text says “cloud copy”, never “database” or “sync”. |
| **Sign in** (Entrar) | Optional. Email link, no password. Signing in alone uploads nothing; a phone is linked by the parent's answer, except where nothing is at stake (see **Linked phone**). |
| **Linked phone** | A phone whose log the cloud copy follows for an account. It links by the parent's first answer (Copy, Start empty, Restore or Keep), or at once where nothing is at stake. Only a linked phone copies its log; signing in to another account unlinks it. |
| **Waiting** | The log has changes the cloud copy does not have yet. Shown as a quiet line on Conta (“Alterações por copiar” / “Changes waiting”), never a toast. Changing the language does not make the log waiting. |
| **Restore** | Replace this phone's event types, entries and sleep routine figures with the cloud copy. The phone keeps its own language, sky and baby profile. Happens by itself when an empty phone signs in; needs a confirm when the phone already has a log. |
| **Start empty** | The answer to “Copy this phone's log?” that removes the log, with the sleep routine figures, from this phone (after a confirm) and links the phone with an empty log, so the next Save is what gets copied. |
| **Choice screen** | Shown when the phone and the cloud copy both have a log and do not share a history, or another phone copied in the meantime. Lists each side's entry count and latest entry date. The parent keeps this phone's log or restores the cloud copy, each after a confirm. |
| **Sign out** | Stops copying. The log stays on the phone; a warning shows first if changes are waiting. |
| **Delete account** | After a confirm, removes the account and its cloud copy. The log on the phone stays. |

## The assistant inbox

Optional, inside the cloud copy group. An outside assistant proposes entries; the phone still writes the log and the server still never merges (ADR 0002). User-facing text says “entradas do assistente” / “entries from the assistant”, never “inbox”, “database” or “sync”.

| Term | Definition |
| --- | --- |
| **Assistant** (Assistente) | An outside program the parent trusts, such as a personal bot that turns a voice note into entries. It holds the **assistant key** and can only queue **proposed entries**. It cannot read the log, the cloud copy or what became of an entry. |
| **Voice note** (Nota de voz) | A spoken message the parent sends to their assistant, such as “mamou 15 minutos, esquerdo”. Audio and transcript stay with the assistant: NapTap only ever receives the proposed entries (ADR 0003). Where the assistant is unsure, it asks the parent and proposes nothing for that entry. |
| **Assistant key** (Chave do assistente) | One secret per account that lets the assistant queue **proposed entries** and nothing else: it cannot read the log or the cloud copy, sign out, or delete the account. Shown once, when it is made on Conta; a new key or a revoke stops the old one. |
| **Proposed entry** | One entry the assistant sends, in the log's own kinds and with absolute times (the assistant reads spoken times as Europe/Lisbon). It is in the log only once a linked phone adds it; the assistant is told only that it is queued. |
| **Batch** | The entries of one message from the assistant. More than ten in one batch wait on Conta (“Adicionar N entradas do assistente?”, **Adicionar** or **Descartar**); ten or fewer are added at once. |
| **Added / Not added** | What the phone does with a proposed entry: add it to the log through Save, or leave it out (the log already has it, it overlaps an entry of the same kind, a timer of its kind is already running, or its event type is missing). It never edits, stops or deletes an existing entry. |
| **Assistant toast** | The short line after the phone adds or leaves out entries from the assistant: what was added (“Amamentação, 13:45–14:00”) with **Desfazer** for about eight seconds, or that nothing was added and why. The one exception to the no-toast rule for new rows, because the row did not come from a tap on this phone. |
| **Recent assistant entries** | The last 20 outcomes (added, not added, undone, expired) for 7 days, listed on Conta with the phrase the assistant heard. Kept on this phone. |
| **Waiting for the phone** | Entries queued that the phone has not added yet: while it is signed in but not linked (Conta says how many), a batch over ten (Conta asks), or an entry more than five minutes ahead of the phone's clock (nothing is shown; it is added once the clock catches up). An entry nobody adds in 7 days expires. |

## Reminders

Optional, on this phone only, with no account (ADR 0012). The settings are in the log; the server only holds the list of what to send.

| Term | Definition |
| --- | --- |
| **Reminder** (Lembrete) | A notification NapTap sends for a type, built-in or custom: **after the last one** (a duration from the end of the type's newest entry) or at **daily times** (up to four, on this phone's clock). Can arrive a few minutes late, up to half an hour. |
| **Upcoming notification** | One reminder the phone has worked out for the next seven days: an instant, a title (the type's name) and a body. The phone sends the whole list; the server sends each at its time and never reads the log. |
| **Device** | A phone with reminders on, known to the server by the hash of a secret it keeps beside the log. Not an account: another phone has its own reminders. |

## What parents log

| Term | Definition |
| --- | --- |
| **Built-in activity** | Sleep, breastfeeding, medicine, diaper, or health—fixed kinds with their own circles and loggers. |
| **Event type** | Parent-defined kind (e.g. bottle): name, icon, colour (white unless chosen), whether its entries carry an amount (**Montante**: a number and a unit (g, mg, kg, oz, ml, fl oz, gotas, pçs, c. de chá, c. de sopa, cm), typed on each entry), timer or instant. Removing a type deletes its custom entries (after confirm). |
| **Custom entry** | Entry tied to one event type (instant or timer). It keeps the shape it was logged in: changing the type's timer setting only changes how new entries are logged. |
| **Timer entry** | Sleep, breast session, or timed custom: start + end; no end = **open**. |
| **Instant entry** | Medicine, diaper, health, or instant custom: one point in time. |
| **Open entry** | Timer with no end yet. ≤1 open sleep and ≤1 open breast globally; ≤1 open timer **per** custom type (several timed types may be open together). |
| **Past sleep** | Finished sleep from start/end on idle sleep screen without live timer; note is empty. |

## Sleep and breastfeeding

| Term | Definition |
| --- | --- |
| **Sleep** | Timer entry for one sleep period. Two sleeps may overlap after an edit or **Retomar**; the page that sets the times says so and saves them as typed. |
| **Nap / night sleep** (Sesta / Sono noturno) | What a sleep is, picked on its page. Until the parent picks, the start hour decides: from 07:00 to 18:59 a nap, otherwise the night. Rows title it **Soneca** or **Noite**, and tag it **Dia** or **Noite** (**Ativo** while it runs). Entries from the assistant carry no pick, nor do sleeps started with **Dormir agora**; every screen, the page's **Tipo** and Hoje's cards included, reads them as the start hour's kind (`sleepKindOf`), and saving the page stores the kind it shows. |
| **Breastfeeding session** | One breast timer entry from first side start through completion (one or more side runs). |
| **Side run** | One continuous left or right stint inside a session. |
| **Pause** | Gap between side runs; not in session duration; editable on breast logger when no side runs. |
| **Sleep pause** | The time a stopped sleep stood stopped before **Retomar** reopened it (`pausedMs`, **Pausa** on the edit page). It is not part of the sleep's duration or the day's sleep total; the bar still spans start to end. On an amamentação the pause is the gap between side runs. |
| **Side** | Left or right (E/D in Portuguese, L/R in English). |

## The sleep routine

The parent's own reference, adjusted to their baby. The changed figures go in the **cloud copy** with the log; the baby profile does not (ADR 0008, ADR 0010).

| Term | Definition |
| --- | --- |
| **Sleep routine** (Rotina de sono) | For each **age** of the reference: time awake, naps (how many and how long in all), night sleep, total sleep, and the night feeding gap. Each is a range, lowest to highest. |
| **Age** (of the routine) | A row of the reference, from one month up to the next (**5–6 meses**), or from 2 years on. The baby's age picks the row; without a birth date there is none. |
| **Reference** (Referência) | The figures the routine starts from, from the parent's sleep sheet. Built into the app; the parent cannot change it, only **adjust** over it. |
| **Adjusted** (Ajustado) | A figure the parent set for an age in place of the reference. Setting it back to the reference figure, or **Repor referência**, removes the adjustment. |
| **Time awake** (Tempo acordado) | The wake window: how long the baby is typically awake between sleeps at that age. The pale band on Hoje's arc and the **next sleep** come from it. |
| **Next sleep** (Próximo sono) | While the baby is awake: when the baby last woke plus the time awake for their age, as a clock window (**Próximo sono 13:45 – 14:30**). Hoje says it under the arc; Dia draws it as a band on the track. Never a countdown. |
| **Nap total** (Soneca total) | Hoje's card of today's naps: their length (the part on the day, less pauses, a running one up to now) and how many. A nap is a sleep as **Nap / night sleep** reads it, as its row is titled: the parent's pick, or the start hour until they pick. Counting only a stored pick left out the naps a parent never picked, which are most of them. Against the nap time for the age in Rotina it says what is left before its top (**sobra**); under the minimum it says so. |
| **Night sleep start** (Entrada sono noturno) | Hoje's card of when tonight's night sleep is due: when the baby last woke from a nap today plus the time awake for the age, as a clock window. While a nap runs it counts as ending now, so the window moves later as the nap goes on. It is the planned start, not when the night began: once a night sleep starts after the last nap, the card says it has begun. |
| **Night feeding gap** (Jejum noturno) | The longest stretch at night the baby is expected to go between feeds at that age. Shown on Rotina; nothing on Hoje reads it. |

## Medicine, diaper, and health

| Term | Definition |
| --- | --- |
| **Medicine dose** | Instant: name (≤80 chars), amount above 0 and up to 10 000, unit drops or ml. The edit page labels the amount **Dose** (`medicine.amount`). The Portuguese name of the kind is **Remédio** everywhere (circle, Dia's add sheet, edit page title), never Medicamentos; English is **Medicine**. |
| **Diaper change** | Instant: wet, dirty, or both. |
| **Health note** | Instant: title ≤80 characters. |

## Baby and language

| Term | Definition |
| --- | --- |
| **Baby profile** | Optional name (≤80 characters) and birth date for header and age line. Stays on the phone: never in the cloud copy. |
| **Week of life** | On age line when birth date is set (with months/days). |
| **Locale** | `pt` (default first visit) or `en`; copy and date labels from the app catalog. |

## Time

| Term | Definition |
| --- | --- |
| **Calendar day** | Local date. Entries appear on every day they overlap (including sleep across midnight). |
| **Selected day** | Day Dia is showing; the journal follows it. |
| **Overlap** | Entry counts on a day if any part of its range (or instant time) falls there; open timers use “now” until stopped. |

## Confirmations and notices

| Term | Definition |
| --- | --- |
| **Discard changes dialog** | Unsaved edits on a logger, the **baby sheet** or a Rotina age sheet: discard or save. On a logger, header Back stays above the dimmer and closes the topmost confirm (delete/remove first, then an open discard). On a sheet the question takes the form's place, and the X, Escape or a tap outside go back to the form. |
| **Delete entry dialog** | Before removing an entry: keep or remove. Failed save keeps entry and dialog open. |
| **Remove event type dialog** | Before removing a type and its custom entries: keep or remove. Failed save keeps type and dialog open. |
| **Recovered log notice** | Unreadable save cleared; empty log saved on this phone. |
| **Save failed notice** | Write failed; change not applied. A failed Save while the phone adds entries from the assistant does not show it (they stay queued and the next pull tries again); the parent's own **Desfazer** on the assistant toast does. |

## Word choice (agents)

Use the **Term** column in this file in issues, specs, and UI copy. Do not substitute:

- **Entry** — not “event” for a stored row; not “activity” as a noun for one row
- **Event type** — not for the five built-ins
- **Built-in activity** — not “event type”
- **NapTap** for the app, **log** for what it keeps — not “database”, “sync”, or “commit” in user-facing text. The code called both “Daybook” until November 2026; ADRs and PRODUCT.md history still say “Daybook log”. The saved keys moved to the new names with a migration (ADR 0009).
- **Save** — not “persist” or “upload”
- **Cloud copy** — not “backup” in user-facing text; “backup” is the implementation name (`src/backup`, `/api/backup`, `BackupRecord`), and the server's shared core (accounts, sign-in, the one store) is `src/server`
- **Entries from the assistant** — not “inbox” in user-facing text; “inbox” is the implementation name (`/api/inbox`)
- **Voice note** — not “recording” or “audio”: NapTap never holds either
- **Logger** — not “modal” or “form route”
- **Locale `pt` / `en`** — not “pt-PT” as a code label unless documenting storage literally
