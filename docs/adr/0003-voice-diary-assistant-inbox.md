---
status: proposed
date: 2026-10-29
---

# Voice diary: the assistant turns a voice note into proposed entries, and asks when it is unsure

ADR 0002 built the door: an outside **assistant** holding the **assistant key** can queue **proposed entries**, and the linked phone adds them to the log. It left open how a spoken note becomes those entries (its section 10 put "voice transcription, the Grok Bot itself, and any NapTap UI for recording audio" out of scope). This ADR decides that, so the first caller (the parent's personal bot) and any later one work to the same rules.

**Decision in one paragraph.** Transcription and the mapping from phrases to entries happen **in the assistant, not in NapTap**. NapTap never receives audio, and the inbox contract from ADR 0002 does not change. The assistant reads times in **Europe/Lisbon against its own clock** and sends absolute instants. When a phrase is ambiguous it **asks the parent and posts nothing for that entry**; it never guesses a side, an hour, a unit or a dose. Portuguese (pt-PT) comes first; English follows the same rules. Nothing in this ADR changes app code.

## Context

- **What the inbox accepts** (ADR 0002, sections 2–3 and 6): `POST /api/inbox` with the assistant key, at most 20 items per POST and 6 POSTs / 20 new items per hour, entries in the Daybook's own kinds (`sleep`, `breast`, `medicine`, `diaper`, `health`, `custom`) with ISO instants that carry an offset, a start, end or `at` no more than five minutes ahead of the server, no `pausedMs`, a breast entry with at least one side run, notes and `heard` up to 3 000 characters, a medicine name or health title up to 80. An entry that breaks a field rule is 400. The other refusals are not about the phrase: 413 over 20 items, 50 pending or 256 KB, 429 (with `Retry-After`) over the hourly POST or item limit, 409 when an id comes back with a different entry, 401 for a bad or revoked key.
- **What the key can see** (ADR 0002, section 2 and option F): nothing. It cannot read the log, the event types, or whether an item was added or skipped. `stored` only means queued. So the assistant cannot check a note against the log, and it cannot tell an open sleep on the phone from none.
- **What the phone does** (ADR 0002, sections 4–5): adds up to ten entries at once with a toast and **Desfazer**, holds a larger batch on Conta, and skips (never edits) an entry that overlaps one already in the log or clashes with an open timer. It never closes, stops or deletes an existing entry.
- **The user.** One parent, one hand, often at night, who would rather say "mamou, esquerdo, quinze minutos" to a bot than open the logger. Wrong health data is worse than a missing row: the parent is asleep on their feet and may not check the toast.
- **A gap in ADR 0002.** Its worked example ("mamou 15 minutos") has no side, yet its section 3 says the assistant must not guess one. This ADR settles it: the assistant asks.

## Decision

### 1. Transcription happens in the assistant, and NapTap never receives audio

The parent sends the voice note to their own assistant. The assistant (or a speech service it uses) turns it into text, then into proposed entries, and posts them with the key. NapTap receives structured entries and, optionally, the phrase it heard (`heard`).

Privacy consequences, to carry into the consent text, and into the legal review that ADR 0001 and ADR 0002 listed as open (ADR 0001 dropped it as a launch condition on 6 November 2026; it was not done):

- **Audio never reaches NapTap's server, database, logs or backups.** There is no upload route, no recording UI and no speech processor in NapTap's subprocessor list.
- **The assistant is the parent's processor, not NapTap's.** Whatever speech-to-text or language model the bot uses (the first one is a Grok Bot) sees the audio or text of a note about a child's health under the parent's agreement with that provider. NapTap neither chooses nor controls it. The privacy notice must say so, in the same place it describes the assistant key.
- **`heard` is the phrase behind one entry, not the transcript.** A voice note often holds other speech. The assistant sends for each item only the words that produced that entry (or omits `heard`), so the inbox and Conta's "recent assistant entries" never hold an unrelated conversation. The existing 3 000-character cap stays; this is a rule for callers, not a new server check.
- **The assistant should not keep the audio** longer than it needs to post. NapTap cannot enforce that; the ADR records it as the expectation for a bot the parent configures.

### 2. How phrases become entries (pt-PT first)

The contract with NapTap is the inbox parser. The rules below are what a well-behaved assistant does before it reaches that parser. The assistant's prompt is its own business; the table is a set of examples, not a list NapTap tests or promises to recognise.

| Kind | Example phrase (pt-PT) | Proposed entry | Ask instead when |
| --- | --- | --- | --- |
| Breastfeeding | "mamou às 15h, 15 minutos, peito esquerdo" | `breast`, `startedAt` 15:00, `endedAt` 15:15, one `left` run covering the span | The side is not said. Also: "dos dois lados, 15 minutos" with no split (how long on each?) |
| Breastfeeding, two sides | "5 minutos no esquerdo e 10 no direito, agora" | `breast`, two runs in order, back to back, ending now | The runs do not add up, or the order is not clear |
| Breastfeeding, open | "começou a mamar no direito" | `breast` with `endedAt: null`, one open `right` run starting now | — (the phone will skip it if a feed is already running, ADR 0002 section 5) |
| Sleep, finished | "dormiu das 14h às 15h30" | `sleep`, 14:00–15:30 | — |
| Sleep, open | "adormeceu às 14h" / "dormiu às 14h" | `sleep` with `endedAt: null` from 14:00 | — |
| Diaper | "fralda suja agora" / "xixi e cocó há 10 minutos" | `diaper`, `condition` `dirty` / `both`, `at` now / now − 10 min | The condition is not said ("mudei a fralda") |
| Medicine | "deu 2,5 ml de Brufen às 20h" | `medicine`, name "Brufen", amount 2.5, unit `ml`, `at` 20:00 | See below: any unit other than **gotas** (drops) or **ml**, a missing amount, or a missing name |
| Health | "teve febre, 38,2" | `health`, a short title the parent said ("Febre 38,2 °C") | — |
| Custom | "deu biberão" | A `custom` item only if the assistant already knows the event type's `typeId`; otherwise **not posted** and the parent is told | The type is not one the assistant knows |

Further rules:

- **One note, several entries, one POST.** "Mamou às 15h, quinze minutos, esquerdo, e fralda suja agora" is two items in one POST (so one batch, ADR 0002 section 4). A note that yields more than ten entries waits on Conta for a yes, as any batch does.
- **Medicine is never converted.** NapTap stores a dose as drops or ml. "5 mg", "meio comprimido" or "uma colher" is not converted: the assistant asks for the dose in ml or drops, or tells the parent to log it on the phone. Turning mg into ml is a dosing calculation, not a transcription, and a wrong one is a health risk.
- **A health title is the parent's words**, as said. The inbox refuses a title over 80 characters (400) and does not trim, so for a longer sentence the assistant puts a short title the parent would recognise in `title` and the rest in `note`, or asks; it never cuts the parent's words silently. The assistant does not diagnose, name a condition the parent did not say, or add advice.
- **Nothing is edited, stopped or deleted by voice.** "Acordou" with no start in the note cannot be posted: the inbox adds rows, it cannot close the open sleep on the phone (ADR 0002, sections 5 and 10). The assistant says so and the parent stops the sleep with the round button. A complete "dormiu das 14h às 15h30" is fine because it is one new row.
- **A pause is not proposed.** The inbox refuses `pausedMs`; "pausou" is not something the assistant can express.
- **Retries and reprocessing reuse ids.** The assistant derives each item's `id` from the voice note's message id and the entry's position in it (for example a UUIDv5 of both). The same note processed twice then posts the same ids, and ADR 0002's idempotency makes the second POST a `duplicate`, not a second row. A **corrected** entry, such as the parent re-dictating a wrong time, needs a new id, because the tombstone from the first one is final (ADR 0002, section 5). If the same id comes back with a different entry the answer is 409; the assistant does not retry with a new id on its own, it tells the parent.
- **English** follows the same mapping with "fed on the left for 15 minutes", "dirty diaper now" and so on. The entries carry no language, the app's pt/en setting is not read by the assistant, and the toast and Conta are the app's own text.

### 3. Times: Europe/Lisbon, against the assistant's clock

This extends ADR 0002, section 6; it does not change it.

- **Relative phrases** ("há 20 minutos", "agora", "há meia hora") are read against the assistant's own clock at the moment it processes the note, then sent as an absolute instant. The assistant uses the Europe/Lisbon time zone from a time zone database, never a fixed `+01:00`, so the offset is right on both sides of the last Sunday of March and October.
- **Only for a note it is processing as it arrives.** If the assistant can see the note is older than it is (a backlog, a bot that was down), "há 20 minutos" is relative to the wrong moment. It treats the relative phrase as ambiguous and asks (section 4).
- **Clock times with no date** ("às 14h", "às 15:30") mean the latest such time that is not in the future (allowing ADR 0002's five minutes of skew): today if it has passed, otherwise yesterday. If that is more than 12 hours ago the assistant asks, since a parent saying "às 14h" at 10:00 more likely means something else. A named day ("ontem às 22h", "hoje às 6h") is taken as said.
- **Twelve-hour readings are ambiguous.** "Às 3", "às 3h" and "às 7" without "da manhã", "da tarde", "da noite", "da madrugada" or a 24-hour form ("15h", "03:00") could be either half of the day. The assistant asks. This covers the issue's own example "mamou às 3h".
- **Daylight-saving nights.** On the night the clocks go back the local hour 01:00–02:00 happens twice (25 October 2026 was one). A time in it is ambiguous and the assistant asks which occurrence, never picking the first by default. On the night they go forward (the last Sunday of March) 01:00–02:00 does not exist in Lisbon. A time in it has no occurrence to choose, and either offset would be stored as a clock time the parent did not say, so the assistant asks for another time.
- **Duration-only phrases** ("mamou 15 minutos", "dormiu duas horas") end at the assistant's now, as in ADR 0002. This is the one place the number of minutes is read and the rest is assumed; it holds only under the same condition as relative phrases (the note is being processed as it arrives).
- **Not in the future.** The assistant never posts a start, end or `at` more than a minute or two ahead of its clock. The server's five minutes is the limit of what it forgives, not a budget for the assistant to use.

### 4. Ambiguity: ask the parent, post nothing for that entry

When a phrase could mean more than one thing, or something the Daybook needs is missing, the assistant:

1. **Asks one short question** in the same chat the voice note came from, with the readings spelled out ("Às 3 da manhã ou às 3 da tarde?", "Esquerdo ou direito?").
2. **Posts nothing for that entry until the parent answers.** Entries in the same note that are clear are posted at once and are not held back for it.
3. **Says plainly what it did not log** if the parent does not answer, or cannot be reached. There is no timeout on NapTap's side, and the inbox has no "draft".
4. **Never writes a doubt into the entry.** The assistant does not put "talvez às 15h" into `note` to let the parent fix it on the phone.

What counts as ambiguous is deliberately wide: a missing or unclear breast side, a 12-hour time without a part of the day, a time in a repeated or skipped daylight-saving hour (which occurrence, or another time), a clock time more than 12 hours back, a relative phrase on an old note, a diaper with no condition, a dose with no amount, a unit that is not drops or ml, a split of a feed that the numbers do not support. Anything the inbox parser would 400 for a field reason is also something the assistant should have asked about, not posted. A 413, 429 or 401 is not about the phrase: the assistant does not ask the parent to rephrase, it backs off (honouring `Retry-After`) or tells the parent the key needs attention, and a 409 is reported to the parent (section 2).

### 5. What the assistant tells the parent afterwards

`stored` means queued, not logged (ADR 0002, section 2). The assistant's reply says the phone will add the rows when the app opens, in words like "na fila; o telemóvel adiciona quando abrires a app", and never "registado" or "guardado". It does not claim the entry was added or skipped, because it cannot know. The toast on the phone and Conta's recent list are where the parent learns that.

### 6. What NapTap changes

Nothing. No route, no parser rule, no UI and no flag. The key, the rate limits, the 20-item cap and the five-minute skew are as ADR 0002 set them. The expectations above are for assistants, and live in this ADR until a separate, shorter document for people configuring a bot is worth writing (it would link here and stay in step with the parser).

`GLOSSARY.md` gets one term, **Voice note**, so product and UI copy say the same thing about what the parent sends.

## Considered options

### A. Transcribe on the phone

The app records the voice note, transcribes it in the browser or with an on-device model, parses it locally, and logs through `commit(recipe)` without the inbox. This is the strongest privacy story: nothing leaves the phone except what the cloud copy already carries. **Not chosen now.** Browser speech recognition is not on-device in every browser (some send the audio to the vendor), an on-device model that handles Portuguese and phrase parsing is a large download for a page that loads on a bad connection, and it needs a recording UI that ADR 0002 excluded. It is **deferred, not rejected**: nothing here blocks it, and it would reuse `applyProposedEntry` and the same ambiguity rules. It also needs no account, which is a point in its favour.

### B. A NapTap server API that transcribes

The phone uploads the audio to a NapTap route, which calls a hosted speech and language service and queues the items. **Rejected.** It puts audio of a child's health facts on NapTap's server and on a third-party processor that NapTap would have to choose, contract and name in the privacy notice, which widens the GDPR Article 9 review that is already open. It turns the inbox from a write-only door for a bot the parent trusts into a service NapTap runs, with its own cost and abuse limits, and it breaks the boundary ADR 0002 drew in section 10.

### C. The assistant guesses, or guesses and flags

Pick the likeliest side or hour and post, with the doubt in the note; or post what is clear and drop the rest silently. **Rejected.** A wrong breast side or a wrong dose looks like a right one in the log, and the toast is easy to miss one-handed at 3am. "Ask" costs a short exchange; a wrong dose in the Daybook costs the parent's trust in it. Dropping the rest without telling the parent is the same failure as a lost entry.

### D. A fixed phrase grammar as a NapTap contract

NapTap lists the accepted phrases and tests them as fixtures. **Rejected for now.** It couples NapTap to one bot's way of handling Portuguese and to one language, for rules that are mostly about how a person speaks, not about the Daybook. The inbox parser is the contract; examples help authors.

### E. Match a spoken "acordou" to the open sleep

Let the assistant stop the open timer. **Rejected.** The key is write-only and cannot see the log; closing an existing entry is what ADR 0002 excludes (sections 5 and 10).

## Consequences

- **No code, flag or schema change.** The ADR is read by whoever configures the bot and by the later consent text. A change to the rules (a different default zone, English first, the assistant reading the type list) is a later ADR, not a patch.
- **The cost of asking.** A parent who says "mamou 15 minutos" and gets "Esquerdo ou direito?" has to answer, which is more than one tap. That is the trade for not writing an unchecked guess into health data. If parents find it too much, the likely answer is a remembered side in the bot, which is the bot's feature.
- **The assistant can still be wrong in ways the parser cannot see.** It can mishear "2,5" as "25" (the parser accepts up to 10 000) or "Brufen" as another name. The only defences are the toast, **Desfazer**, the edit page and Conta's recent list, plus the assistant reading the entry back to the parent. A bot that does the last is better than one that does not, and this ADR recommends it without being able to test it.
- **Privacy is split in two.** NapTap's part (what reaches the inbox, the 7-day and 30-day lives, deletion) is covered by ADR 0001 and ADR 0002. The part before the key (audio, the transcript, the language model) is outside NapTap and cannot be audited by it. The consent text should say that, and a legal review, if one is ever done, should treat the assistant as the parent's processor.
- **Reprocessing is safe, correction is explicit.** Deriving ids from the note and the position makes a redelivered voice note a no-op, and it makes a re-dictated correction need a new id on purpose.
- **Testing.** Nothing in NapTap changes, so no new tests. The inbox tests from ADR 0002 already cover what the assistant can send. If a reference assistant is ever written in this repository, the table in section 2 and the cases in sections 3 and 4 become its fixtures: "mamou às 3h" asks, "dormiu às 14h" is an open sleep at 14:00 Lisbon, a time in the repeated hour asks, "5 mg" is not posted.

## Open questions

- **A guide for bot authors.** Whether a shorter, bot-facing page (the key, the endpoint, the parser errors, the rules above) is worth shipping with the app, and where it lives. It would restate this ADR, so it waits for a second caller.
- **Reading the type list.** A redacted list of event types would let the assistant post custom entries by name ("deu biberão"). Still a new read surface and its own decision (ADR 0002, open questions).
- **On-device voice.** Whether to build option A later, and whether it removes the need for an account for parents who want only the voice diary.
- **Consent text.** Whether it must name the assistant as a processor the parent chose (ADR 0001 and ADR 0002 list the consent text as open).
