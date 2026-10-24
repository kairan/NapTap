---
status: proposed
date: 2026-10-24
---

# A pending inbox for the assistant: the phone still writes the log, the server still never merges

ADR 0001 made the phone the source of truth. The server holds one snapshot per account, written by one linked phone at a time, and it never merges. That is now built (`src/backup/`, PRs #61–#65), behind `NEXT_PUBLIC_CLOUD_BACKUP=1`.

This ADR adds a **pending inbox** so an outside assistant (the parent's personal Grok Bot is the first caller) can turn a voice note into Daybook entries without becoming a second writer of that snapshot. The assistant posts **proposed entries** to the inbox. The linked phone pulls them, applies them to the local Daybook log through `commit(recipe)` — the same Save contract as a tap — and the ordinary cloud-copy upload then copies the new log. The snapshot API does not change. A parent who never signs in, or a build with the inbox flag off, sees no change.

The assistant does not use the email-link session. It authenticates with a per-account **assistant key** the parent creates on Conta and can revoke.

## Context

### What is already built (ADR 0001)

- `commit(recipe)` in `src/daybook/commit.ts` still means: the recipe runs, `saveDaybook` writes `naptap.daybook.v1`, and the change is visible only if that write worked. Logging never waits on the network.
- The cloud copy is one row per account (`backup` in `src/backup/server/store.ts`). `PUT /api/backup` is a compare-and-set on `baseVersion`. A 409 is a choice, never a merge.
- Sign-in is an email magic link. The session is the `naptap_session` cookie: `HttpOnly`, `Secure` in production, `SameSite=Lax`. `/api/backup` also checks `Origin` against `Host` and requires `Content-Type: application/json`. Account flows (request a link, sign out, delete the account) are Server Actions.
- A phone is **linked** only after the parent's first confirm (Copy, Start empty, Restore, or Keep), or when nothing is at stake. Signing in alone does not upload. Signing in to another account unlinks the phone.
- Deleting the account removes the account, its snapshot, its login tokens and its sessions. The log on the phone stays.
- Locale and sky are not in the snapshot. Custom entries whose event type is missing are dropped by `parseDaybook`. At most one open sleep and one open breast; at most one open timer per custom event type. Those rules live in the recipes in `src/daybook/log.ts` and in the parser.

### What the parent wants

The parent is in **Europe/Lisbon**. They send a voice note to their assistant, for example "mamou 15 minutos, dormiu às 14h". The assistant transcribes that into structured **entries** using the Daybook's real kinds — sleep, breastfeeding, medicine dose, diaper change, health note, and (later) a custom entry whose event type already exists on the phone — and must get them into the log.

They cannot type every nap. They also cannot let the assistant `PUT /api/backup`. That would make the bot a second writer, trip the 409 choice screen, and break the one-writer rule that ADR 0001 exists to protect.

### Constraints

- **ADR 0001 still holds.** The server does not merge. The assistant does not write the snapshot. The phone is the only writer of the Daybook log.
- **Logging still never waits on the network.** Pulling the inbox is in the same family as the cloud-copy upload (app open, foreground, the quiet timer), not inside a parent tap.
- **A failed Save still changes nothing**, and an inbox problem must not reuse the save-failed notice (same rule ADR 0001 set for uploads).
- **This is still health data about a child.** The inbox holds the same kinds of facts as the snapshot (medicine doses, health notes, diaper changes). The GDPR Article 9 constraint and the legal review in ADR 0001's open questions apply to the inbox and to the assistant key. This ADR only records that.
- **The assistant is not a browser on this origin.** It cannot present the `SameSite=Lax` session cookie, and it must not gain sign-out or delete-account power. `/api/backup`'s Origin check would reject it on purpose.
- **Spoken times are local; stored times are absolute.** "14h" means 14:00 in Europe/Lisbon. The Daybook already stores ISO instants (`startedAt`, `endedAt`, `at`) and displays them in the phone's local zone.

## Decision

### 1. The inbox is a queue of proposed entries, not a second snapshot

```text
account
backup        (unchanged: one snapshot, one writer)
inbox_token   (account_id PRIMARY KEY, token_hash, created_at)
inbox_item    (account_id, id, entry, heard, created_at, expires_at)
```

- An inbox item is one proposed **entry** plus bookkeeping. It is not a Daybook log, not a snapshot, and not a merge patch.
- The assistant **adds items**. The linked phone **applies** them with `commit(recipe)` and then **acks** them. The server deletes what the phone acked. Nothing in this path calls `putBackup`.
- After a successful apply the log is **waiting**, and the existing upload loop (`src/backup/upload.ts`) copies it the same way it copies a tap.

```mermaid
sequenceDiagram
    participant Parent
    participant Assistant as Assistant (Grok Bot)
    participant Inbox as /api/inbox
    participant Phone as Phone (localStorage)
    participant Backup as /api/backup

    Parent->>Assistant: voice note ("mamou 15 minutos, dormiu às 14h")
    Assistant->>Assistant: transcribe into proposed entries (ISO times)
    Assistant->>Inbox: POST items + assistant key (Bearer)
    Inbox-->>Assistant: 200 stored (same id again is a no-op)

    Note over Phone: linked, app open / foreground / quiet timer
    Phone->>Inbox: GET pending (session cookie, same origin)
    Phone->>Phone: commit(applyProposed) → Save on this phone
    Phone->>Inbox: POST ack (applied and skipped ids)
    Note over Phone: log is waiting (hash ≠ uploadedHash)
    Phone->>Backup: PUT snapshot + baseVersion (unchanged)
    Backup-->>Phone: 200 { version }
```

### 2. The assistant authenticates with a revocable key, not the email-link session

- The parent creates the key on Conta, in the Cloud copy group, only while signed in. Creating a new key revokes the old one. There is **at most one** assistant key per account. The secret is shown **once**; after that Conta only says that a key exists, with **Revogar** / **Revoke**.
- The server stores the SHA-256 of the key, the same way it stores login tokens and sessions (`hashToken` in `src/backup/server/tokens.ts`). The secret is a `newToken()` value (32 random bytes, base64url).
- The assistant sends `Authorization: Bearer <key>` on `POST /api/inbox`. That is the only thing the key can do. It cannot `GET` or `PUT /api/backup`, cannot read the inbox, cannot request a sign-in link, cannot sign out, and cannot delete the account.
- Token create and revoke are **Server Actions** (one-off forms on Conta, session required), like `requestSignInLink` and `deleteAccountAction`.
- `POST /api/inbox` is a **Route Handler**. There is no Origin check: the caller is a server, not this site. There is no CORS: a browser is not a supported caller. The handler still requires `Content-Type: application/json`, caps the body, and never logs the body or the raw key.
- A bad or revoked key is 401. The answer does not say whether the account exists.

The session cookie stays what ADR 0001 made it: the phone proving it is the signed-in parent on this origin.

### 3. Item shape and idempotency

One POST may carry several items (one voice note is often two entries). Each item is:

```text
{
  id: string,          // client-generated, 1–80 chars; this is also the entry id
  entry: DaybookEntry, // one proposed entry, same shape parseDaybook already reads
  heard?: string       // optional original phrase, trimmed, max 3 000 characters
}
```

`entry.id` must equal the item `id`. One id is enough to retry, to apply, and to skip a row the log already has.

The assistant, not the server, invents the id (a UUID). It must reuse that id when it retries the same proposed entry. The server treats:

| POST | Result |
| --- | --- |
| New id, `entry` passes the inbox parser | Store. 200 `{ id, status: "stored" }` |
| Same id, same `entry` (canonical JSON) | Already stored. 200 `{ id, status: "duplicate" }` — not a second row |
| Same id, different `entry` | 409. Nothing is stored |
| `entry` fails the inbox parser | 400. Nothing is stored |

The inbox parser is the same field rules as `parseEntry` in `src/daybook/storage.ts` (kinds, ISO times, name/title/amount/unit/condition, note length, breast `runs` with a `side`, custom `typeId`), **plus**:

- Every instant (`startedAt`, `endedAt`, `at`, each run) is an ISO-8601 string **with an offset** (`Z` or `±HH:MM`). A timezone-less `2026-10-24T14:00:00` is 400: `Date.parse` would read it in the server's zone, which is not Lisbon.
- Future starts and future ends are 400. (The recipes already refuse them; failing at POST keeps a bad item out of the queue.)
- Instant `at` in the future is 400, not silently clamped. The assistant, not the inbox, decides what the parent said.
- `kind` is one of `sleep`, `breast`, `medicine`, `diaper`, `health`, or `custom`. A custom entry whose `typeId` the phone does not have is stored (the assistant cannot see the types) and **skipped on apply** — see section 5. The first version does not invent event types.
- A breastfeeding entry without at least one valid side run is 400. The assistant must not guess a side; if the voice note did not say E/D, it asks before posting.
- A medicine dose without a name, an amount in `(0, 10 000]`, and a unit (`drops` or `ml`) is 400. A health note without a title is 400. A diaper change without `wet` / `dirty` / `both` is 400.
- At most 20 items per POST, at most 50 pending items per account, body capped well under the backup's 4 MB (64 KB is enough for a voice note). Over the cap is 413.

`heard` is bookkeeping for Conta and for the undo toast. It is not copied into `entry.note` unless the assistant put it there. The server does not rewrite notes.

### 4. The phone applies items; it does not ask the parent to file them

**Auto-apply**, with a short toast and **Desfazer**.

The parent already said the thing to the assistant. A review queue on the phone would be a second confirmation of a one-handed 3am note, and it would hide the new row behind a Conta visit. The new row in the list is still the record; the toast is there because this row did **not** come from a tap on this phone.

This is a deliberate exception to the Sky one-tap rule (no "Registado" toast, no Desfazer). That rule assumes the parent just tapped. Inbox apply is the case where they did not. Waiting cloud-copy status stays a quiet line on Conta; this toast is not that status.

What happens:

1. Only a **linked** phone pulls. The same moments as the upload loop: app open, foreground, and the quiet timer. The pull is not inside `commit` for a tap. Two tabs share a Web Lock (`naptap.daybook.inbox`) so they do not apply the same item twice.
2. `GET /api/inbox` uses the session cookie and the same Origin / Content-Type checks as `GET /api/backup`.
3. For each pending item whose id is not already in the log and not already in the phone's inbox bookkeeping (`naptap.daybook.inbox.v1`): run `applyProposedEntry(state, entry, now)` through `commit`. That recipe uses the proposed id (it does not call `newId()`), the same validation as the existing recipes, and the same open-timer rules (≤1 open sleep, ≤1 open breast, ≤1 open timer per custom type).
4. A successful Save adds the entry. A recipe that returns the same state (conflict, missing custom type, open-timer clash) counts as **skipped**. A failed Save stops the batch, acks nothing new, and does **not** show the save-failed notice; the next pull retries.
5. After the batch, the phone acks **applied** and **skipped** ids (`POST /api/inbox/ack`, session, same origin). The server deletes those rows. The phone remembers the ids until the ack lands, so a lost ack does not apply them again.
6. If at least one entry was applied, a toast names what landed (one line, using the glossary kinds: "Amamentação, 13:45–14:00" / "Sono, 14:00–…") and offers **Desfazer** for about eight seconds. Desfazer deletes those entries through `commit(deleteEntry)` and they stay acked, so they do not come back. After that, a wrong row is edited or removed from its edit page, like any other entry.
7. More than 10 unacked items in one pull is not auto-applied. Conta asks "Adicionar N entradas do assistente?" and the parent adds them or discards them. That is the safety valve for a leaked key dumping a queue, not the path for a two-entry voice note.

Signed in but **not linked**: the assistant may still POST (the account exists). The phone does not apply. Conta says the inbox has items waiting until the phone is linked, so a Restore cannot wipe rows the new phone just applied. After the parent answers Copy / Restore / Keep / Start empty, the next pull applies onto the log they chose.

### 5. Conflicts with entries already in the log

The inbox **adds**. It never edits, stops, or deletes a row that is already on the phone.

| Situation | Apply |
| --- | --- |
| The log already has this `id` | Skip (already applied, or the parent kept the row). Ack. |
| Same kind, overlapping time | Skip. Ack as skipped. Conta can say one entry was not added because it was already in the log. |
| Instant, same kind, within two minutes, same distinguishing field (diaper condition, medicine name, health title, custom `typeId`) | Same as overlap. |
| Applying an open sleep (or breast, or timed custom) while one of that kind is already open | Skip. The recipe would no-op; we do not close the open one. |
| Applying a *finished* sleep while a sleep is open | Skip. `createCompletedSleep` already refuses this; the inbox does not grow a second sleep under an open one. |
| Custom `typeId` the phone does not have | Skip. We do not create an event type from the inbox (the 12-type cap and unique names stay a parent action). |
| Breast / sleep / custom timer whose end is before its start | Already 400 at POST. |

"Overlapping time" for a timer is the start–end interval (an open end is "now"). For an instant it is the two-minute window above. We do **not** try to match "mamou 15 minutos" onto an open breast the parent started by hand. If both exist, the parent deletes the extra row.

Skipped is terminal for that item. Retrying the same id will 200 `duplicate` and the phone will skip again. A corrected entry needs a new id.

### 6. Times and timezone

- The assistant interprets spoken clock times in **Europe/Lisbon** and sends **absolute** instants. "dormiu às 14h" on 24 Oct 2026 (WEST, UTC+1) is `2026-10-24T13:00:00.000Z` or `2026-10-24T14:00:00.000+01:00`, not `14:00` and not a timezone-less ISO string.
- Duration-only phrases become a finished interval ending at "now" (the assistant's clock) unless the parent named an end. "mamou 15 minutos" is a finished breastfeeding session: `startedAt` 15 minutes before `endedAt`, one side run covering that span, `endedAt` set. "dormiu às 14h" with no duration is an **open** sleep starting at 14:00 Lisbon.
- The phone does not reinterpret the numbers. It displays the stored instant in the phone's local zone, as it already does. If the parent travels, the row stays at the same absolute time.
- NapTap does not tell the assistant the zone. The first caller is a personal bot the parent configures; Lisbon is the documented default. A later change of default is a product decision, not a snapshot field.

### 7. Expiry and cleanup

- An unacked item lives **7 days** from `created_at`, then the next inbox read or write for that account deletes it. There is no cron in the JSON-file store ADR 0001 shipped; sweep-on-access matches `claimLinkRequest`.
- An acked item is deleted at once. The server does not keep an applied archive. The log on the phone (and then the cloud copy) is the record.
- The phone's `naptap.daybook.inbox.v1` only remembers ids it has applied or skipped and not yet acked, plus the last pull time. It is not a second log. A parent who never used the inbox does not have the key.

### 8. When the feature is off, or the phone is not ready

| Case | `POST /api/inbox` | Phone |
| --- | --- | --- |
| `NEXT_PUBLIC_ASSISTANT_INBOX` is not `1` | 404 | No key UI, no pull. Cloud copy unchanged. |
| Cloud backup flag off | 404 (no account) | No Conta cloud group, so no key. |
| Key missing or revoked | 401 | Conta can still create a key once the parent is signed in. |
| Signed in, not linked | 200 stored | No apply. Conta says items are waiting. |
| Signed out on this phone | 200 stored (key is not the session) | No pull. Items wait until a linked phone opens, or they expire. |
| Account deleted | 401 | Inbox is gone (section 9). |

The inbox flag is **separate** from `NEXT_PUBLIC_CLOUD_BACKUP`. Backup can stay on while this stays off. The inbox cannot turn on without backup: there is no account to hang the key on, and no linked phone to apply.

Classic `/` has no cloud-copy group today; this stays on `/sky`, like the rest of ADR 0001.

### 9. Privacy and account deletion

- **Deleting the account** removes the account, the snapshot, login tokens, sessions, the assistant key hash, and every inbox item. That extends `deleteAccount` in `src/backup/server/store.ts`. The log on the phone stays, including any entries already applied.
- **Signing out** stops pulls and uploads. It does not revoke the key and does not empty the inbox. A new phone that signs in, links, and pulls will still apply what is waiting.
- **Revoking the key** stops new POSTs. Items already in the inbox stay until apply, discard, or expiry.
- The server never logs request bodies, `heard`, or the raw key (ADR 0001 operations rule).
- A future GDPR export, when it exists, must include pending inbox items as well as the snapshot. Export is still out of scope (ADR 0001).
- Giving the key to the assistant is the parent's act. NapTap does not send the Daybook log to the bot. The bot already has the voice note. The legal review still has to cover a parent-held key that can enqueue health-shaped rows.

### 10. What stays out of scope

- Voice transcription, the Grok Bot itself, and any NapTap UI for recording audio.
- The assistant reading the Daybook log or the snapshot (`GET /api/backup` stays session-only).
- The assistant writing the snapshot, editing or deleting existing entries, stopping an open timer, changing the baby profile, or creating an event type.
- Per-record sync, a second parent, a second writer device (still ADR 0001 "Deferred").
- Push, email, or a badge that items are waiting while the app is closed.
- Custom event types as a first-class assistant feature (apply will take a `custom` item whose `typeId` already exists; it will not create types or resolve types by name).
- Browser callers, CORS, and using the email-link session as an API key.
- Hosting, the database vendor, the email sender, and the consent text — still ADR 0001's open questions. The inbox uses the same `BackupStore` persistence.

## Considered options

### A. The assistant writes the snapshot (`PUT /api/backup`)

Rejected: that is a second writer. The next phone upload 409s and the parent gets the choice screen. ADR 0001 forbids a silent merge, so the bot cannot "just add a nap" this way.

### B. Reuse the email-link session

Rejected: `SameSite=Lax` and the Origin check exist so a third party cannot call `/api/backup`. A session in a bot would also let it sign out and delete the account. The assistant key is narrower on purpose.

### C. Review every item before it lands

Rejected as the default. Safe against a leaked key and against a bad transcription, but it turns a voice note into a filing task on the phone. The 10-item confirm (section 4) keeps the leak case. A wrong row has Desfazer, then the edit page.

### D. The assistant emails the parent a magic "add these rows" link

Rejected: the parent already has to open the app for the rows to become the log (the phone is the writer). A second inbox (email) does not remove that, and it puts health data in mail.

### E. Per-record sync, with the assistant as a device

Deferred with the rest of ADR 0001's sync. It would let the bot write records directly, and it brings every hazard on that checklist (revision gaps, echoes, parser caps). The inbox is the small door that does not require it.

## Consequences

- **`commit(recipe)` and `/api/backup` do not change contract.** New code is an inbox store, a bearer POST, a session GET/ack, one recipe (`applyProposedEntry`), a small bookkeeping key, Conta controls for the key, and the toast. No recipe in `src/daybook/log.ts` needs to start calling the network.
- **Product docs.** `PRODUCT.md`, `docs/prd/daybook-as-built.md` and `GLOSSARY.md` change in the PR that ships the inbox, not in this one. Until then this ADR is proposed. User-facing words to add then: **Assistente / Assistant**, **Chave do assistente / Assistant key**. The inbox is an implementation name; Conta can say "entradas do assistente" / "entries from the assistant". Still never "database" or "sync". **Save** still means written on this phone.
- **Operations.** Same as ADR 0001: no body logs, EU residency, deletion that actually deletes. A leaked key can only enqueue proposed entries, and only up to the cap; it cannot read the log. Revoke is the response.
- **Testing** (when it is implemented). Pure functions, one case per row of the tables in sections 3 and 5, plus: **Flag off.** Every new route is 404. **Key scope.** A bearer request to `/api/backup` is 401; a session POST to `/api/inbox` is 401. **Idempotent POST.** The same body twice stores one row. **Linked apply.** A linked phone pulls two items (breast 15 min, open sleep at 14:00 Lisbon), both land with those ids, ack clears the inbox, the log is waiting, the next upload is a normal 200. **Not linked.** Items stay; the log does not change. **Open sleep already running.** The proposed sleep is skipped and acked. **Duplicate of a hand-logged nap.** Overlap skip. **Undo.** Desfazer removes the applied ids; a later pull does not put them back. **Delete account.** Key and items are gone; the phone's log still has what it already Saved. **Timezone.** `2026-10-24T14:00:00` is 400; `2026-10-24T14:00:00.000+01:00` applies as 13:00 UTC. The existing e2e smokes stay green with both flags off. A new e2e (flag on, second dev server, like `e2e/cloud.spec.ts`) covers: create key, POST two items with the key, open `/sky`, both rows visible after reload.
- **Rollout, one stacked PR per step:** (1) store, assistant key, `POST /api/inbox`, GET/ack, flag, delete-account cleanup; (2) pull, `applyProposedEntry`, bookkeeping key, Web Lock; (3) Conta key UI, toast with Desfazer, the 10-item confirm, the not-linked waiting line; (4) product docs and glossary.

## Open questions

- **Rate limit in production** once there is a real host (a starting point: 30 POSTs per hour per account). The JSON-file store only needs the cap in section 3.
- **Whether the assistant may later read a redacted type list** (event type ids and names, no entries) so it can post custom entries by name. That is a new read surface and needs its own decision. Until then custom items work only if the assistant already knows the `typeId`.
- The hosting, auth-library, email-sender and consent questions in ADR 0001, including whether the consent text must mention the assistant key.
