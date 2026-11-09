# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One parent for now, one baby for now, on this phone. The parent checks the day and logs the next thing with one hand, at any hour, including the middle of the night.

## Product Purpose

NapTap is the baby-care log at `/`. It keeps sleep, feeds, medicine, diapers, health, and parent-defined event types on the device. Success means the parent can see the day and the current state, record the next care action, and trust that a failed save left the log unchanged.

## Positioning

The history lives on this phone. A parent can choose to sign in, and NapTap then keeps one **cloud copy** of the log so a lost or replaced phone does not lose it. The account is optional: a parent who never signs in uses NapTap exactly as before. Logging never waits on the network, and a failed write does not change what is already saved.

## Operating Context

The parent uses a phone, often with one hand, in ordinary daylight and in a dark room. The app is Portuguese (pt-PT) by default and English in full, including breast sides (E/D and L/R). Corrections, notes, and back-dating stay in the full-screen loggers. Many days at once stay on Timeline. The Isaac sample day (`src/naptap/domain/sample.ts`) is demonstration data for tests and development builds, not the parent's log.

## Capabilities and Constraints

Confirmed on `main` today, and kept by the redesign:

- Built-in activities: sleep, breastfeeding by side, medicine, diaper, health.
- Up to twelve custom event types (instant or timer).
- The log saves under `naptap.log.v1`. A log saved under the key's old name is moved there on the first load (ADR 0009).
- Memory changes only after the local write succeeds.
- No countdown. (Until 9 November 2026 also no predicted clock time; Hoje now names the next sleep as a clock window, see below.)

Confirmed for the redesign on 11 October 2026:

- Início shows a typical wake-window hint: elapsed time awake against a band for the baby's age. The hint never states a clock time. Until the real ranges arrive, the band is the typical duration for the baby's age (from the table in `src/naptap/domain/wake-window.ts`, which began in Legacy NapTap) plus or minus 15 minutes. That width is temporary. (Replaced 9 November 2026: the band is now Rotina's time awake for the age, and the next sleep is named as a clock window beside the hint.)
- The sky follows the local clock: dawn 06:00, day 09:00, dusk 17:00, night 21:00. An open sleep does not change the sky. Conta can pin one sky instead (Amanhecer, Dia, Entardecer, Noite); "Pela hora do dia" is the default. A pinned sky stays put. (Changed 13 October 2026: there is now a control. Changed 14 October 2026: an open sleep no longer turns the sky to night.)
- Timeline stays as the multi-day screen after the Dia tab exists.

Confirmed for the redesign on 15 October 2026, after the first hands-on test:

- A running sleep or amamentação has a round stop button on its row in Início's recent list (**Acordou** / **Terminar**). Running rows in that list, and Dia's live card, count seconds (`12min 7 s`). The big number on Início and on the edit page stays in whole minutes, and only the state word is announced. This replaces the earlier rule, from the same day, that no running timer counts seconds.
- A stopped sleep, amamentação or timed custom entry can be taken back up from its edit page (**Retomar**; on an amamentação, pick the side). On a sleep the time it stood stopped is a **pause**, not time asleep; on an amamentação it is the gap between side runs, which is also Pausa. A timed custom entry has no pause, so the time it stood stopped stays in its length.
- Sleep has a **Pausa** like the amamentação: it is left out of the sleep's length and the day's total, can be edited on the edit page (also while the sleep runs), and can never be longer than the sleep (or, on an amamentação, longer than the time since it started less the time on the breast). The day strip still draws a sleep from its start to its end.
- Times on the Sky pages are picked on 24 hour wheels that open under the row, with no AM or PM, whatever the phone's clock setting; the date uses the phone's own date picker. Pausa and other durations use hours, minutes and seconds wheels. The classic loggers at `/` keep the browser's pickers.
- A sleep started this second shows in Início's recent list at once, not at the next minute.
- For testing on a phone, a production build made with `NEXT_PUBLIC_SHOW_DEV_SAMPLE=1` keeps the sample-day button on Conta; a normal build hides it. This is temporary.

Confirmed for the redesign on 16 October 2026:

- The typical time awake for the baby's age is a pale band on the arc ahead of the sun, not a gauge in the state card. The arc is back at its full height. (Changed 17 October 2026.)
- Início's state card only informs: the typical-awake hint, the time already awake before a sleep, a feed's side times, and "asleep since" under a feed. It has no logging buttons (only **Definir nascimento** while the birth date is missing), and it is left out when it has nothing to say. Sono and Amamentação are always the first two circles and open their panels, as they did while the card was folded. The card is fixed: the fold chevron and its saved choice are gone. (Changed 17 October 2026.)
- A timed row in Início's list (sleep, amamentação, a timed custom type) shows its span, `10:18 – 10:52`, and `10:18 – Em curso` while it runs; an instant shows only its time. (Changed 17 October 2026.)
- The Estatísticas view (the seven-day chart) is removed from Dia, which now has only Diário and Semana. (Changed 17 October 2026.)
- Dia's Diário and Semana switch with one small round button in the top row, beside the baby's avatar on Diário and beside the date on Semana, named for the view it opens. The pill above the tab bar is gone, so the journal and the week list get that height back. (Changed 17 October 2026.)
- Início's list shows every row of today, newest first (it showed three, then six). It runs down to the dock, and the page scrolls when the list is longer than the screen. (Changed 17 October 2026.)
- The day and dawn skies are calmer. Day is a flatter, lighter blue. Dawn keeps its peach to a thin band at the horizon and shows no stars. Cards and lists take their sky's own tint (blue on day, violet on dawn) instead of near-black slabs, including Dia's day journal. White text stays above 5.8:1 on every card, and dusk and night are unchanged. With the system's more-contrast setting on, lists stay solid ink with a firm edge.
- Sky screens are denser on the phone: secondary text is 13px (chip labels 12px), the cards and rows have less padding, so more of the day fits without scrolling. The browser is also told not to offer a translation of the app. (Changed 16 October 2026.)
- A one-tap log (sleep, amamentação, diaper, medicine) shows no "Registado" toast and has no **Desfazer**. The new row in the list is the confirmation, and a wrong tap is corrected from its edit page. (Changed 16 October 2026. The only exception is a row that did not come from a tap on this phone: the assistant inbox's toast, 24 October 2026.)
- (Superseded on 17 October 2026: the card has no buttons or chevron, and Sono and Amamentação are always circles.) Início's state card (the hint, the gauge, Sono and Amamentação) folds away with a chevron on its top edge, and the choice is kept on the phone (`naptap.sky.nowCardHidden`). While it is folded, Sono and Amamentação lead the row of circles (ringed while a timer runs) and, like Fralda, open a panel under the row instead of logging at once: Sono holds Dormir agora (Acordou while asleep, with Mais detalhes), and Amamentação holds Esquerdo and Direito with the next side filled (Parar, which ends the feed, and the other side during a feed; a feed left paused keeps Terminar) and ends in Mais detalhes. Both panels stay open after a tap so the next step is already there, unlike Fralda and Remédio, which close once they log. A timed custom type's circle opens the same kind of panel (Iniciar, then Parar, with Mais detalhes while it runs) instead of the full page; instant custom types still open their form. The amamentação edit page works the same way: Parar on the running side ends the feed, and Terminar appears only on a paused one. A chevron in the card's place brings the card back. (Changed 16 October 2026.)
- Every timer, custom ones included, shows in Início's list the moment it starts, with its seconds counting and a round stop button. On every Sky edit page Voltar is a round arrow at the top left, opposite the trash, and Guardar (with a check icon) or the page's main action has the bottom dock to itself. The new-sleep page no longer has a past-sleep form (**Já passou**); it only has Iniciar. (Changed 16 October 2026.)

Confirmed on 23 October 2026 (ADR 0001): an optional cloud copy, behind `NEXT_PUBLIC_CLOUD_BACKUP=1` and off by default until the operator turns it on (hosting, the sign-in library and the email sender are decided; the legal review was dropped as a condition on 6 November 2026 and not done). Sign-in is by email link. The phone stays the source of truth and the server keeps one snapshot per account, written by one phone at a time. It never merges: when the phone and the cloud copy disagree, the parent chooses. Signing out keeps the log on the phone, and deleting the account removes the cloud copy only.

Confirmed on 24 October 2026 (ADR 0002): an optional **assistant inbox**, behind `NEXT_PUBLIC_ASSISTANT_INBOX=1` (which also needs `NEXT_PUBLIC_CLOUD_BACKUP=1`) and off by default, with the same open questions as the cloud copy, and the same dropped legal review, which would also have had to cover a parent-held key. A signed-in parent can make one **assistant key** on Conta (shown once, revocable) and give it to an outside assistant, such as a personal bot that turns a voice note into entries. The assistant can only queue proposed entries; it cannot read the log or the cloud copy, and it never writes the snapshot. The phone pulls the queue when the app opens or comes back to the foreground, adds the entries to the log through the same Save as a tap, and the cloud copy then copies them as it copies anything else. Because that row did not come from a tap, a short toast names what was added and offers **Desfazer** for about eight seconds (an exception to the one-tap rule below). An entry that overlaps one already in the log, a feed or sleep that is already running, or a custom type this phone does not have is not added, and the toast and Conta say why. More than ten entries in one message wait on Conta for a yes. Spoken times are read in Europe/Lisbon by the assistant and sent as absolute instants.

Confirmed on 25 October 2026: the Sky app is the home page. The classic Daybook screens and Legacy NapTap (`/legacy`) are removed, so there is one app at `/`. `/sky` and `/daybook` redirect to `/`; `/legacy` is a 404. A log that Legacy NapTap saved under `naptap.v1` stays in the browser's storage but nothing reads it, and the banner that pointed at `/legacy` is gone. The cloud copy and the assistant inbox, which lived on `/sky`, are now on the home page.

Confirmed on 5 November 2026: two sleeps may overlap after an edit (a start moved back over an earlier sleep, an end moved later over the next) or after **Retomar** on an earlier sleep. NapTap saves what the parent typed and warns on the edit page and the new-sleep page; it refuses, trims and confirms nothing, and changes no other sleep. The day's sleep total counts each sleep in full, so an overlap counts twice.

Confirmed on 6 November 2026 (ADR 0009): the old app name is gone from the code. `/daybook` is a 404 like `/legacy`, and the three keys the app saves under (the log, the cloud copy record, the inbox record) have new names; a phone that saved before the change keeps its data, because the first load moves it.

Confirmed on 6 November 2026 (ADR 0008): the cloud copy holds the event types and the entries, not the baby's name or birth date. They stay on the phone; a restore leaves them as they are, and a new phone asks for them again.

Undecided, and out of this redesign: a second baby, a second parent, and sync between phones or parents.

## Brand Commitments

The product name is NapTap, and so is the app at `/`.

Voice is plain pt-PT and plain English. New labels ship in both.

Binding direction, chosen 11 October 2026: new screens share the Sky system (the stylesheet is `src/naptap/sky.css`). Início is that home. Dia uses a day-journal layout on the same system. The paper-board home is not the direction. The mocks this was chosen from (`design/explore/`, variants E and B) were removed from the repo on 25 October 2026 and are in git history.

Dia stays on the dark Sky system and follows the sky (decided 15 October 2026), not the cream paper of the earlier mock B.

Confirmed on 9 November 2026 (ADR 0010):

- A fourth tab, **Rotina**, holds the parent's sleep routine reference by age (time awake, naps, night sleep, total sleep, night feeding gap) and its notes. The parent adjusts any figure for any age, and can put it back to the reference. Tummy time, starting solids and the leap diary from the same sheet are not in it.
- Rotina says, above the figures, that they are a guide and not a rule: a baby who sleeps a little more or less than the range is normal.
- The wake-window band on Hoje's arc is the time awake for the baby's age from Rotina, the reference or the parent's figure. The ±15 minutes around the Legacy table are gone.
- Hoje names the next sleep while the baby is awake: **Próximo sono 13:45 – 14:30**, the wake-up time plus the time awake. It is a window, not a single minute, and there is no countdown. Past the window it says when the window ended; a one-minute window says "por volta das".
- The parent's routine figures are in the cloud copy with the event types and entries, so a new phone gets them with a restore. The baby's name and birth date still stay on the phone (ADR 0008).

## Evidence on Hand

- `GLOSSARY.md` records the app on `main`.
- The PRDs (`docs/prd/daybook-as-built.md`, `docs/prd/daybook-redesign.md`) were removed from the repo on 3 November 2026. They are in git history.
- The Sky and Day journal mocks lived in `design/explore/` until 25 October 2026. They are in git history.
- There are no usage numbers, testimonials, or support records in the repo. Do not invent them.

## Product Principles

- Check the day and log the next thing, one-handed, at any hour.
- The phone's log is the product. A failed save changes nothing, and the cloud copy is only a backup of it. An assistant can only propose entries; the phone is still the only writer of the log.
- Guidance is a range for the baby's age, from a reference the parent can adjust. It may name a clock window (the next sleep), or "around" one time when the range is a single figure; never an exact predicted minute or a countdown.
- One parent and one baby until that decision changes. The optional cloud copy is a backup, not a second parent.
- Portuguese and English stay complete together.

## Accessibility & Inclusion

Targets are large enough for one thumb. Text on the night sky stays readable. A formal standard beyond that was not set.
