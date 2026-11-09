# NapTap

The baby-care log at `/` on NapTap: one phone, Portuguese or English, with an optional account for a **cloud copy**. Parents use **Hoje**, **Dia**, **Rotina** and **Conta**, open **loggers** to record or edit, and everything lives in the **log** on this device. (`/sky` redirects to `/`; the old classic app and Legacy NapTap no longer exist, and their URLs are 404.)

## Navigation

| Term | Definition |
| --- | --- |
| **Bottom navigation** | **Hoje** (Today), **Dia**, **Rotina** (Routine), **Conta** (opens on Hoje). Hidden while a logger is open. |
| **Timeline** | One 24-hour strip per day, newest first (**Semana** inside Dia); optional filter to one built-in or custom type at a time. |
| **Account** | **Conta**: the baby, the language, and the sky. In development builds only, a control can load a sample day. Conta also holds the **Cloud copy** group (see “The cloud copy”), shown only in builds with `NEXT_PUBLIC_CLOUD_BACKUP=1`, and inside it the **Assistant** group (see “The assistant inbox”), shown only when `NEXT_PUBLIC_ASSISTANT_INBOX=1` too. |
| **Baby sheet** | Name and birth date, from the header avatar, the baby row on Conta, or **Definir nascimento** on Início. |
| **Logger** | The page to log or edit a built-in activity, a custom type, or define a **new event type** (name, icon, colour, timer or instant). Saving a new type closes the page. |
| **Hoje** / **Início** | The first tab (`today/`): the sky arc with the baby's wake window, and the **activity circles** that log with one tap or open a panel. |
| **Dia** | The second tab (`day/`). A round switch (beside the avatar on Diário, beside the date on Semana) flips between the day journal, **Diário** (so it never shares a name with the Dia tab), and the multi-day **Timeline** (**Semana**). Dia keeps its view while the parent visits another tab. |
| **Rotina** | The third tab (`routine/`): the **sleep routine** for the baby's age and for every age, and notes from the same reference. |
| **Conta** | See **Account** (`account/`). |
| **Edit page** | The logger page for one entry (`logger/`): back, remove and **Guardar**. Tapping an entry opens it on that entry, and so does **Mais detalhes** while that sleep, feed or timer runs. Otherwise **Mais detalhes**, Dia's add sheet, and the **Remédio**, **Saúde** or instant custom circle with nothing logged yet open it in create mode (timers show **Iniciar** first, instants open empty). |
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
| **Linked phone** | A phone that has answered the first confirm (Copy, Start empty, Restore, or Keep) for an account, or that needed none: an empty phone with no cloud copy, or a phone whose log already equals the cloud copy, is linked at once, and an empty phone whose account has a cloud copy is linked by restoring it by itself. Only a linked phone copies its log. Signing in to another account unlinks it. |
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
| **Assistant key** (Chave do assistente) | One secret per account, made on Conta while signed in. Shown once, when it is made (it stays on screen if the parent leaves Conta and returns, until “Já guardei a chave”). Afterwards Conta says that a key exists and when it was made, with **Criar nova chave** / **Create a new key** (after a confirm, since the old key stops working) and **Revogar** / **Revoke**. It is not the sign-in session: it cannot sign out, delete the account or touch the cloud copy. |
| **Proposed entry** | One entry the assistant sends, with the log's own kinds and absolute times (Europe/Lisbon is how the assistant reads spoken times). A custom entry is only added when its event type already exists on the phone. “Queued” is all the assistant is told: the entry is in the log only once the phone adds it, which a linked phone does when the app opens, comes back to the foreground or online, about once a minute while it is open and visible, or when the parent taps **Adicionar** on a batch over ten. |
| **Batch** | The entries of one message from the assistant. More than ten in one batch wait on Conta (“Adicionar N entradas do assistente?”, **Adicionar** or **Descartar**); ten or fewer are added at once. |
| **Added / Not added** | What the phone does with a proposed entry: add it to the log through Save, or leave it out. Left out when the log already has it, it overlaps an entry of the same kind (two minutes for an instant with the same condition, name or type), a sleep or feed is already running, or the event type is missing. Never edits, stops or deletes an existing entry. |
| **Assistant toast** | The short line after the phone adds or leaves out entries from the assistant: what was added (“Amamentação, 13:45–14:00”) with **Desfazer** for about eight seconds, or that nothing was added and why. The one exception to the no-toast rule for new rows, because the row did not come from a tap on this phone. |
| **Recent assistant entries** | The last 20 outcomes (added, not added, undone, expired) for 7 days, listed on Conta with the phrase the assistant heard. Kept on this phone. |
| **Waiting for the phone** | Entries queued that the phone has not added yet: while it is signed in but not linked (Conta says how many), a batch over ten (Conta asks), or an entry more than five minutes ahead of the phone's clock (nothing is shown; it is added once the clock catches up). An entry nobody adds in 7 days expires. |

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
| **Breastfeeding session** | One breast timer entry from first side start through completion (one or more side runs). |
| **Side run** | One continuous left or right stint inside a session. |
| **Pause** | Gap between side runs; not in session duration; editable on breast logger when no side runs. |
| **Sleep pause** | The time a stopped sleep stood stopped before **Retomar** reopened it (the edit page). Stored as `pausedMs`, shown and editable as **Pausa** on a sleep (also while it runs, never longer than the sleep), and left out of its duration and the day's sleep total; the bar still spans start to end. Across midnight each day takes a share of it in proportion to the time the sleep spent on that day, since a pause has no place of its own. On an amamentação the pause is the gap between side runs, kept the same way after **Retomar**. A timed custom entry reopened with **Retomar** has no pause; the time it stood stopped stays in its length. |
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
| **Next sleep** (Próximo sono) | On Hoje while the baby is awake: when the baby last woke plus the time awake for their age, as a clock window (**Próximo sono 13:45 – 14:30**). Never a countdown. |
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
