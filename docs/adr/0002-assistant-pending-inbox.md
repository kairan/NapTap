---
status: accepted
date: 2026-10-24
---

# A pending inbox for the assistant: the phone still writes the log, the server still never merges

ADR 0001 made the phone the source of truth. The server holds one snapshot per account, written by one linked phone at a time, and it never merges. That is now built (`src/backup/`, PRs #61–#65), behind `NEXT_PUBLIC_CLOUD_BACKUP=1`.

This ADR adds a **pending inbox** so an outside assistant (the parent's personal Grok Bot is the first caller) can turn a voice note into Daybook entries without becoming a second writer of that snapshot. The assistant posts **proposed entries** to the inbox. The linked phone pulls them, applies them to the local Daybook log through `commit(recipe)` — the same Save contract as a tap — and the ordinary cloud-copy upload then copies the new log. The snapshot API does not change. A parent who never signs in, or a build with the inbox flag off, sees no change.

The assistant does not use the email-link session. It authenticates with a per-account **assistant key** the parent creates on Conta and can revoke.

## Context

### What is already built (ADR 0001)

- `commit(recipe)` in `src/naptap/storage/commit.ts` still means: the recipe runs, `saveLog` writes `naptap.daybook.v1`, and the change is visible only if that write worked. Logging never waits on the network.
- The cloud copy is one row per account (`backup` in `src/server/store.ts`). `PUT /api/backup` is a compare-and-set on `baseVersion`. A 409 is a choice, never a merge.
- Sign-in is an in-app 6-digit email code (originally an email magic link; updated 12 December 2026 in ADR 0001). The session is the `naptap_session` cookie: `HttpOnly`, `Secure` in production, `SameSite=Lax`. **`PUT /api/backup`** checks `Origin` against `Host` and requires `Content-Type: application/json`. **`GET /api/backup`** does neither: it trusts the session cookie and `SameSite=Lax` (browsers omit `Origin` on a same-origin GET, and `sameOrigin()` in `src/backup/server/backup-api.ts` is false when it is missing). Account flows (request a code, verify a code, sign out, delete the account) are all Server Actions.
- A phone is **linked** only after the parent's first confirm (Copy, Start empty, Restore, or Keep), or when nothing is at stake. Signing in alone does not upload. Signing in to another account unlinks the phone.
- Deleting the account removes the account, its snapshot, its login tokens and its sessions. The log on the phone stays.
- Locale and sky are not in the snapshot. Custom entries whose event type is missing are dropped by `parseLog`. At most one open sleep and one open breast; at most one open timer per custom event type. Those rules live in the recipes in `src/naptap/domain/log.ts` and in the parser.

### What the parent wants

The parent is in **Europe/Lisbon**. They send a voice note to their assistant, for example "mamou 15 minutos, dormiu às 14h". The assistant transcribes that into structured **entries** using the Daybook's real kinds — sleep, breastfeeding, medicine dose, diaper change, health note, and (later) a custom entry whose event type already exists on the phone — and must get them into the log.

They cannot type every nap. They also cannot let the assistant `PUT /api/backup`. That would make the bot a second writer, trip the 409 choice screen, and break the one-writer rule that ADR 0001 exists to protect.

### Constraints

- **ADR 0001 still holds.** The server does not merge. The assistant does not write the snapshot. The phone is the only writer of the Daybook log.
- **Logging still never waits on the network.** Pulling the inbox is in the same family as the cloud-copy upload (app open, foreground, the quiet timer), not inside a parent tap.
- **A failed Save still changes nothing**, and an inbox problem must not reuse the save-failed notice (same rule ADR 0001 set for uploads).
- **This is still health data about a child.** The inbox holds the same kinds of facts as the snapshot (medicine doses, health notes, diaper changes). The GDPR Article 9 constraint applies to the inbox and to the assistant key, and so did the legal review in ADR 0001's open questions, which ADR 0001 dropped as a condition on 6 November 2026 (it was not done). This ADR only records that.
- **The assistant is not a browser on this origin.** It cannot present the `SameSite=Lax` session cookie, and it must not gain sign-out or delete-account power. `PUT /api/backup`'s Origin check would reject it on purpose.
- **Spoken times are local; stored times are absolute.** "14h" means 14:00 in Europe/Lisbon. The Daybook already stores ISO instants (`startedAt`, `endedAt`, `at`) and displays them in the phone's local zone.

## Decision

### 1. The inbox is a queue of proposed entries, not a second snapshot

```text
account
backup           (unchanged: one snapshot, one writer)
inbox_token      (account_id PRIMARY KEY, token_hash, created_at)
inbox_item       (account_id, id, batch_id, entry, heard, created_at, expires_at)
inbox_tombstone  (account_id, id, entry_hash, status, created_at)
inbox_rate       (account_id, post_at[], item_at[])   // sliding hour, like claimLinkRequest
```

- An inbox item is one proposed **entry** plus bookkeeping. It is not a Daybook log, not a snapshot, and not a merge patch.
- The assistant **adds items**. The linked phone **applies** them with `commit(recipe)` and **acks** them (applied acks wait for the cloud copy; see section 4). The server then keeps a **tombstone** of that id so a retry cannot enqueue it again, and deletes the pending row. Nothing in this path calls `putBackup`.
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
    Phone->>Inbox: GET pending (session cookie)
    Phone->>Phone: commit(applyProposed) → Save on this phone
    Note over Phone: applied ids stay unacked until the copy lands
    Phone->>Backup: PUT snapshot + baseVersion (unchanged)
    Backup-->>Phone: 200 { version }
    Phone->>Inbox: POST ack (applied after 200; skipped at once)
    Inbox-->>Phone: tombstone the ids
```

### 2. The assistant authenticates with a revocable key, not the email-link session

- The parent creates the key on Conta, in the Cloud copy group, only while signed in. Creating a new key revokes the old one. There is **at most one** assistant key per account. The secret is shown **once**; after that Conta only says that a key exists, with **Revogar** / **Revoke**.
- The server stores the SHA-256 of the key, the same way it stores login tokens and sessions (`hashToken` in `src/server/tokens.ts`). The secret is a `newToken()` value (32 random bytes, base64url).
- The assistant sends `Authorization: Bearer <key>` on `POST /api/inbox`. That is the only thing the key can do. It cannot `GET` or `PUT /api/backup`, cannot read the inbox, cannot ask whether an item was applied, cannot request a sign-in link, cannot sign out, and cannot delete the account. `POST` means **queued**, not "in the log". The bot's copy should say the phone will add the rows when it opens.
- Token create and revoke are **Server Actions** (one-off forms on Conta, session required), like `requestSignInCode` and `deleteAccountAction`.
- `POST /api/inbox` is a **Route Handler**. There is no Origin check: the caller is a server, not this site. There is no CORS: a browser is not a supported caller. The handler still requires `Content-Type: application/json`, caps the body, and never logs the body or the raw key.
- A bad or revoked key is 401. The answer does not say whether the account exists.
- **Rate limit (part of this decision, not an open question):** at most **6 POSTs** and **20 newly stored items** per hour per account. Over either limit is **429** with `Retry-After`. Duplicate retries of an already-known id do not count. The JSON-file store keeps the sliding hour on `inbox_rate`, the same way `claimLinkRequest` keeps its window. A leaked key can therefore drip-feed at most 20 new rows an hour until the parent revokes it; the 50-pending cap is not the leak valve (apply-and-ack would refill it).

The session cookie stays what ADR 0001 made it: the phone proving it is the signed-in parent on this origin.

### 3. Item shape and idempotency

One POST may carry several items (one voice note is often two entries). Each item is:

```text
{
  id: string,          // client-generated, 1–80 chars; this is also the entry id
  entry: LogEntry, // one proposed entry, same shape parseLog already reads
  heard?: string       // optional original phrase, max 3 000 characters
}
```

The server stamps `batchId` (one new id for the whole POST) and `created_at` on every stored item. The assistant does not send those.

`entry.id` must equal the item `id`. One id is enough to retry, to apply, and to skip a row the log already has.

The assistant, not the server, invents the id (a UUID). It must reuse that id when it retries the same proposed entry. The server treats:

| POST | Result |
| --- | --- |
| New id, `entry` passes the inbox parser | Store. 200 `{ id, status: "stored" }` |
| Same id, same `entry` (canonical JSON), still pending | Already stored. 200 `{ id, status: "duplicate" }` — not a second row |
| Same id, same `entry`, already a tombstone (applied, skipped, or discarded) | 200 `{ id, status: "duplicate" }` — **not** stored as pending again |
| Same id, different `entry` | 409. Nothing is stored |
| `entry` fails the inbox parser | 400. Nothing is stored |

Without the tombstone, ack would delete the row, the phone would forget the id, and an assistant that never saw the 200 would POST the same id again as if it were new. The next pull would put back a row the parent had undone. Tombstones last **30 days**, then sweep-on-access removes them.

The inbox parser starts from the field rules in `parseEntry` (`src/naptap/storage/storage.ts`) and then **tightens** them. `parseBreast` does not check that runs sit inside the session or that `endedAt` matches the last run; `parseSleep` accepts `pausedMs`; `noteOf` silently trims to 3 000 characters. Those are not enough for a 400. Extra checks, all of them 400:

- Every instant (`startedAt`, `endedAt`, `at`, each run) is an ISO-8601 string **with an offset** (`Z` or `±HH:MM`). A timezone-less `2026-10-24T14:00:00` is 400: `Date.parse` would read it in the server's zone, which is not Lisbon.
- A start, end, or `at` more than **five minutes** after the server's now is 400. A few minutes of clock skew is allowed so "mamou 15 minutos" ending at the assistant's now is not rejected. The assistant still must not post a future nap.
- Instant `at` is not clamped to now. Over-long future is 400; the assistant, not the inbox, decides what the parent said.
- `kind` is one of `sleep`, `breast`, `medicine`, `diaper`, `health`, or `custom`. A custom entry whose `typeId` the phone does not have is stored (the assistant cannot see the types) and **skipped on apply** — see section 5. The first version does not invent event types.
- A breastfeeding entry needs at least one valid side run. The assistant must not guess a side; if the voice note did not say E/D, it asks before posting. Further breast rules: every run starts at or after the session `startedAt`; a run end, when set, is at or after that run's start and at or before the session end; runs are in order (each start at or after the previous end); if `endedAt` is set, there is no open run and `endedAt` equals the last run's `endedAt`; if `endedAt` is null, the last run is the only open run. All but the last two are what every stored entry holds (`entryProblem` in `src/naptap/domain/entry-rules.ts`, which storage applies too). The last two are the inbox's own, like the refused sleep pause: the phone writes a paused feed and a feed that ends after its last run, but a pause is made on the phone, not proposed.
- Sleep and breast items must **not** carry `pausedMs` (absent or `0`). A pause is created on the phone by **Retomar**, not by the assistant.
- A medicine dose without a name, an amount in `(0, 10 000]`, and a unit (`drops` or `ml`) is 400. A health note without a title is 400. A diaper change without `wet` / `dirty` / `both` is 400.
- `entry.note` and `heard`, when present, are at most 3 000 characters. Longer is **400**, not a silent trim. The server does not rewrite notes. A note with spaces or line breaks around it is **400** too: the log stores notes trimmed, as the forms save them, and the inbox does not trim them for the assistant.
- At most **20 items per POST**, at most **50 pending** items per account, body at most **256 KB** (20 × (3 000-character note + 3 000-character `heard`) plus JSON is over 64 KB; 256 KB leaves room and is still tiny next to the 4 MB backup cap). Over a cap is 413.

`heard` is bookkeeping for Conta and for the toast. It is not copied into `entry.note` unless the assistant put it there.

### 4. The phone applies items; it does not ask the parent to file them

**Auto-apply**, with a short toast and **Desfazer**.

The parent already said the thing to the assistant. A review queue on the phone would be a second confirmation of a one-handed 3am note, and it would hide the new row behind a Conta visit. The new row in the list is still the record; the toast is there because this row did **not** come from a tap on this phone.

This is a deliberate exception to the Sky one-tap rule (no "Registado" toast, no Desfazer). That rule assumes the parent just tapped. Inbox apply is the case where they did not. Waiting cloud-copy status stays a quiet line on Conta; this toast is not that status.

What happens:

1. Only a **linked** phone pulls. The same moments as the upload loop: app open, foreground, and the quiet timer. The pull is not inside `commit` for a tap. Two tabs share a Web Lock (`naptap.daybook.inbox`) so they do not apply the same item twice.
2. `GET /api/inbox` is protected the same way `GET /api/backup` is: the **session cookie** and **`SameSite=Lax`**. It does **not** check `Origin` or `Content-Type`. Copying `PUT /api/backup`'s `sameOrigin()` would 403 every pull, because browsers omit `Origin` on a same-origin GET. The JSON answer is `{ items, expired }`. `expired` is the handful of items sweep-on-access dropped since the last GET (id and `heard` only); the phone records them once and the server then forgets them. `POST /api/inbox/ack` is a cookie write, so it **does** check `Origin` against `Host` and requires `Content-Type: application/json`, like `PUT /api/backup`.
3. For each pending item whose id is not already in the log and not already in the phone's inbox bookkeeping (`naptap.daybook.inbox.v1`): run `applyProposedEntry(state, entry, now)` through `commit`. That recipe uses the proposed id (it does not call `newId()`), the inbox parser's checks (section 3), and the open-timer rules (≤1 open sleep, ≤1 open breast, ≤1 open timer per custom type). It does **not** hold the entry to the phone's "not after now" rule for typed times (the logger's changes refuse a future `at`) and it does **not** reuse `isValidEnd` as a hard "now" cut. Instants up to **five minutes after the phone clock** are stored as written. Instants further in the future stay **pending** (not acked) so a wrong clock can catch up; they are not a terminal skip.
4. A successful Save adds the entry. A recipe that returns the same state (conflict, missing custom type, open-timer clash) counts as **skipped**. A failed Save stops the batch, acks nothing new, and does **not** show the save-failed notice; the next pull retries.
5. **When the phone acks.** Skipped ids are acked at once (`POST /api/inbox/ack`, session, Origin + JSON). Applied ids stay unacked until a `PUT /api/backup` **200** whose snapshot contains those ids. Then they are acked. The server deletes the pending row and writes a tombstone. The phone keeps unacked ids in `naptap.daybook.inbox.v1` so a lost ack or a second pull does not apply them again. If the parent **Desfazer**s or deletes an applied row before the ack, the phone acks that id as **discarded** so it does not come back. *(Update, 1 November 2026: uploads now go at once (ADR 0001, section 5), so the applied ack usually lands before the parent can tap Desfazer. The tap still deletes the row, the deletion is uploaded at once, and the item cannot come back: the server already holds its tombstone and ignores the second ack. The tombstone then says applied, not discarded; the assistant is never told either way.)* A 409 choice before the ack leaves the items pending: **Keep this phone's log** uploads, then acks; **Restore** replaces the phone's log and the next pull applies the still-pending items onto the restored log. That is why applied acks wait — otherwise Restore would wipe the only copy of rows the inbox had already forgotten.
6. **Toast and Conta, including skips.** A toast always follows a pull that applied or skipped something. If at least one entry was applied, it names what landed (one line, using the glossary kinds: "Amamentação, 13:45–14:00" / "Sono, 14:00–…") and offers **Desfazer** for about eight seconds. Desfazer deletes those entries through `commit(deleteEntry)` and acks them discarded. After that, a wrong row is edited or removed from its edit page, like any other entry. If everything was skipped, the toast says nothing was added and why (already in the log, a feed already running, …) — it does not stay silent. `naptap.daybook.inbox.v1` keeps the last 20 outcomes (`applied` / `skipped` / `discarded` / `expired`, reason, `heard`, time) for 7 days, so Conta can list them after the server row is gone. Expired items from the GET are recorded the same way. The assistant is not told: the key stays write-only, and `stored` only means queued (section 2).
7. **The >10 confirm is per POST, not per pull.** Items share the server `batchId` from the POST that created them. A batch of 10 or fewer auto-applies (subject to section 5). A batch of 11 or more waits on Conta ("Adicionar N entradas do assistente?"). A later two-item voice note is a new batch and is not stuck behind that prompt. This valve is for one oversized POST, not for a leaked key (that is the hourly rate in section 2) and not for the whole pending queue.

Signed in but **not linked**: the assistant may still POST (the account exists). The phone does not apply. Conta says the inbox has items waiting until the phone is linked, so a Restore at first link cannot wipe rows the new phone just applied. After the parent answers Copy / Restore / Keep / Start empty, the next pull applies onto the log they chose.

### 5. Conflicts with entries already in the log

The inbox **adds**. It never edits, stops, or deletes a row that is already on the phone.

| Situation | Apply |
| --- | --- |
| The log already has this `id` | Skip (already applied, or the parent kept the row). Ack. |
| Same kind, overlapping time (including an open timer, whose end is "now") | Skip. Ack as skipped. The proposed row does **not** land. |
| Instant, same kind, within two minutes, same distinguishing field (diaper condition, medicine name, health title, custom `typeId`) | Same as overlap. |
| Applying an open sleep (or breast, or timed custom) while one of that kind is already open | Skip. The recipe would no-op; we do not close the open one. |
| Applying a *finished* sleep or breast while one of that kind is already open | Skip. The open interval runs to now, so it overlaps the proposed finish (a "mamou 15 minutos" that ends now against a feed left running). `createCompletedSleep` already refuses a second sleep under an open one; the inbox does the same for breast. The parent stops or edits the open row. We do not create a second row. *(Update, 27 December 2026: the parent's own forms no longer refuse it. The + of Hoje and Dia logs a sleep or feed that already ended beside one still running. The inbox still skips, by its own check in `decideTimer`.)* |
| Custom `typeId` the phone does not have | Skip. We do not create an event type from the inbox (the 12-type cap and unique names stay a parent action). |
| Breast / sleep / custom timer whose end is before its start | Already 400 at POST. |

"Overlapping time" for a timer is the start–end interval (an open end is "now"). For an instant it is the two-minute window above. The inbox does **not** match a voice note onto an open timer, and it does **not** leave both rows in the log. Skip is the whole answer; the parent keeps the open row they started by hand.

Skipped is terminal for that item (tombstone). Retrying the same id will 200 `duplicate` and the phone will skip again. A corrected entry needs a new id.

### 6. Times and timezone

- The assistant interprets spoken clock times in **Europe/Lisbon** and sends **absolute** instants. "dormiu às 14h" on 24 Oct 2026 (WEST, UTC+1) is `2026-10-24T13:00:00.000Z` or `2026-10-24T14:00:00.000+01:00`, not `14:00` and not a timezone-less ISO string.
- Duration-only phrases become a finished interval ending at "now" (the assistant's clock) unless the parent named an end. "mamou 15 minutos" is a finished breastfeeding session: `startedAt` 15 minutes before `endedAt`, one side run covering that span, `endedAt` set. "dormiu às 14h" with no duration is an **open** sleep starting at 14:00 Lisbon.
- The five-minute skew budget (sections 3 and 4) is the only slack. The phone does not otherwise reinterpret the numbers, and it does not clamp a dose `at` to "now". It displays the stored instant in the phone's local zone, as it already does. If the parent travels, the row stays at the same absolute time.
- NapTap does not tell the assistant the zone. The first caller is a personal bot the parent configures; Lisbon is the documented default. A later change of default is a product decision, not a snapshot field.

### 7. Expiry and cleanup

- An unacked item lives **7 days** from `created_at`, then the next inbox read or write for that account deletes the pending row, records it in the `expired` list for the next GET, and writes a tombstone so a late retry does not revive it. Sweep-on-access stays, because the phone must see those `expired` notices. *(Update, 26 October 2026: production also runs a daily Vercel Cron at `GET /api/cron/cleanup` so dormant accounts' expired tokens, sessions, items and tombstones do not wait for a visit. The JSON-file store implements the same `cleanupExpired` for tests.)*
- **The cron must preserve the notices.** It does what a pull would do for an account with overdue items (under that account's lock, one short transaction per account): it writes the `inbox_expired` row and the tombstone, and it does not delete a notice the phone has not acked (only the 30-day rule below does). `GET` keeps returning the notice until the phone acks it, so a dormant account still sees "expired" the next time its phone opens. The store test pins this; a later set-based rewrite of the cleanup must not drop it.
- **Notices do not live forever.** A notice carries `heard`, a free-text phrase about a child, so in Postgres `inbox_expired` has a `created_at` (when the item expired) and the cron deletes notices older than the tombstone TTL, **30 days**. Acking removes one sooner. The JSON-file store, which is for development, keeps them until acked.
- An ack (applied, skipped, or discarded) deletes the pending row at once and writes a tombstone. The server does not keep the entry body. The log on the phone (and then the cloud copy) is the record of what landed.
- Tombstones last 30 days (section 3). `inbox_rate` drops timestamps older than one hour.
- The phone's `naptap.daybook.inbox.v1` holds: unacked ids (applied, waiting for the 200 upload, or skip/discard waiting for ack); the last 20 outcomes for Conta (7 days); and the last pull time. It is not a second log. A parent who never used the inbox does not have the key.

### 8. When the feature is off, or the phone is not ready

| Case | `POST /api/inbox` | Phone |
| --- | --- | --- |
| `NEXT_PUBLIC_ASSISTANT_INBOX` is not `1` | 404 | No key UI, no pull. Cloud copy unchanged. |
| Cloud backup flag off | 404 (no account) | No Conta cloud group, so no key. |
| Key missing or revoked | 401 | Conta can still create a key once the parent is signed in. |
| Over the hourly POST or item limit | 429 | No change. |
| Signed in, not linked | 200 stored | No apply. Conta says items are waiting. |
| Signed out on this phone | 200 stored (key is not the session) | No pull. Items wait until a linked phone opens, or they expire. |
| Account deleted | 401 | Inbox is gone (section 9). |

The inbox flag is **separate** from `NEXT_PUBLIC_CLOUD_BACKUP`. Backup can stay on while this stays off. The inbox cannot turn on without backup: there is no account to hang the key on, and no linked phone to apply.

Classic `/` has no cloud-copy group today; this stays on `/sky`, like the rest of ADR 0001. *(Update, 25 October 2026: the classic app was removed and the Sky app now is `/`; see the note in ADR 0001.)*

### 9. Privacy and account deletion

- **Deleting the account** removes the account, the snapshot, login tokens, sessions, the assistant key hash, every inbox item, every tombstone and the rate window. That extends `deleteAccount` in `src/server/store.ts`. The log on the phone stays, including any entries already applied.
- **Signing out** stops pulls and uploads. It does not revoke the key and does not empty the inbox. A new phone that signs in, links, and pulls will still apply what is waiting.
- **Revoking the key** stops new POSTs. Items already in the inbox stay until apply, discard, or expiry.
- The server never logs request bodies, `heard`, or the raw key (ADR 0001 operations rule).
- A future GDPR export, when it exists, must include pending inbox items as well as the snapshot. Export is still out of scope (ADR 0001).
- Giving the key to the assistant is the parent's act. NapTap does not send the Daybook log to the bot. The bot already has the voice note. A legal review would have had to cover a parent-held key that can enqueue health-shaped rows; it is no longer a condition (ADR 0001, "Closing note").

### 10. What stays out of scope

- Voice transcription, the Grok Bot itself, and any NapTap UI for recording audio.
- The assistant reading the Daybook log, the snapshot, or inbox status (`GET /api/backup` stays session-only; the key cannot poll whether an item landed).
- The assistant writing the snapshot, editing or deleting existing entries, stopping an open timer, changing the baby profile, or creating an event type.
- Per-record sync, a second parent, a second writer device (still ADR 0001 "Deferred").
- Push, email, or a badge that items are waiting while the app is closed.
- Custom event types as a first-class assistant feature (apply will take a `custom` item whose `typeId` already exists; it will not create types or resolve types by name).
- Browser callers, CORS, and using the email-link session as an API key.
- Hosting, the database vendor and the email sender — answered in ADR 0001 (Vercel + Neon, Resend). The consent text is still open. The inbox uses the same `ServerStore` persistence.

## Implemented

Shipped as four stacked PRs, in the order of the rollout in "Consequences". It stays **off by default**: a build must set `NEXT_PUBLIC_ASSISTANT_INBOX=1` as well as `NEXT_PUBLIC_CLOUD_BACKUP=1` (`src/inbox/flag.ts`), and with either off every new route returns 404 and the phone behaves as before.

1. **Server** (`src/inbox/{parse,limits,types,actions}.ts`, `src/inbox/server/`, `src/app/api/inbox/`): the inbox parser, the store tables inside `ServerStore` (key, pending items, tombstones, rate window, the once-only expired list) with sweep-on-access, `POST /api/inbox` (bearer key), `GET /api/inbox` and `POST /api/inbox/ack` (session cookie; the ack checks Origin and JSON), key create and revoke as Server Actions, and `deleteAccount` removing all of it.
2. **Phone pull** (`src/inbox/{apply,record,client,pull,use-assistant-inbox}.ts`): `applyProposedEntry` and its skip rules, `naptap.daybook.inbox.v1`, the pull under the Web Lock `naptap.daybook.inbox`, applied acks held until the cloud copy holds the rows (`src/backup/copy-events.ts`, an optional `synced` hook on the upload), and Restore forgetting the applied ids.
3. **Conta and the toast** (`src/inbox/{assistant-section,assistant-inbox,describe}.ts*`, `src/naptap/sky.css`): the key controls, the toast with Desfazer (including all-skip), Adicionar and Descartar for a batch over ten, the waiting line for a phone that is not linked, and the recent list. `e2e/inbox.spec.ts` runs on the same second server as `cloud.spec.ts`, which now has both flags on.
4. **Docs**: `PRODUCT.md`, `docs/prd/daybook-as-built.md` and `GLOSSARY.md`.

### Settled while building

The ADR left these open; they are decisions now.

- **How Conta learns that a key exists.** `GET /api/session` carries `assistantKey: { createdAt } | null` for a signed-in account when the inbox is on, and nothing else about the key. `GET /api/inbox` stays `{ items, expired }`.
- **What counts against the hourly limit.** A POST whose ids are all already known (a retry) stores nothing and counts toward neither limit. The rate check comes before the 50-pending cap. A conflict anywhere in a POST (409) stores nothing from that POST. More than 20 items is 413.
- **Parser details.** Instants are stored as UTC ISO strings (`…+01:00` becomes `…Z`); an impossible date is refused; `mode` is required on a custom entry; fields it does not know are dropped; a medicine name or health title over 80 characters is 400 rather than trimmed (the same rule as notes); an amount that rounds to 0 is 400.
- **Declining a held batch.** The ADR said a batch over ten waits on Conta. Conta offers **Adicionar** and **Descartar**; Descartar acks the batch as discarded without touching the log. A batch stays held while any of its items are on the server, so a leftover is not auto-applied later.
- **A signed-in phone that is not linked** reads the inbox without applying it, so Conta can show the count. That read also drains the server's `expired` list, which is recorded in the phone's bookkeeping like any other.
- **Detecting a row the parent deleted before the ack.** At the next pull, an applied id that is no longer in the log is acked as discarded. Restore is the exception: it forgets the applied ids first, so they are applied again onto the restored log. A pull judges nothing while the saved log cannot be read, and also not in a session where `LogProvider` replaced an unreadable log with an empty one, so that empty log is never mistaken for deleted rows. (After a reload that empty log is simply the log, and rows the phone applied before it was lost are acked as discarded.)
- **The key is shown from memory.** The key just made is held in the inbox state, not in the Conta screen, so leaving Conta before **Já guardei a chave** does not lose it. It is never saved: a reload loses it, and the parent makes a new one. A key made this session counts as a key at once, so making another asks first.
- **Expiry notices wait for an ack.** The server no longer forgets an expiry notice when it answers a GET (a response the phone never received would lose it). `GET` repeats them until the phone's `POST /api/inbox/ack` lists the ids it recorded (`{ acks, expired }`, where `acks` may be empty); the phone ignores a notice for an id it already has an outcome for. The server keeps at most the newest 20, the number of outcomes the phone keeps.
- **Two details of the parser.** An amount with more than two decimals is 400 instead of being rounded (as a note over 3000 characters is), and an instant that an offset would carry before the epoch is refused.
- **Restore and Delete account.** Restore takes the inbox lock while it replaces the log, so a pull in another tab is not in the middle of adding rows (its Save would put the old log back). Delete account tells the inbox at once, before the session is read again, so a pull still waiting on its answer writes nothing. A yes to a held batch is kept while the server still holds any row of that batch, rows already added and waiting for their ack included, so a Restore that makes the phone add them again does not ask again.
- **Writes to the record.** Every change to `naptap.daybook.inbox.v1` reads what is saved at write time (a Restore, an Adicionar or a pull in another tab never gets a stale copy written over it), and Adicionar writes its yes under the inbox lock.
- **Pull moments.** On open (when the phone becomes linked), when the app becomes visible or the phone comes back online, and once a minute while the app is visible. **Adicionar** on a held batch also pulls at once, so that one tap adds entries.
- **A failed Save during a pull** is quiet: `commit(recipe, { quiet: true })` leaves the save-failed notice as it was, and the next pull retries. Desfazer is the parent's own write and uses the ordinary `commit`.
- **What the upload loop reports.** An upload answered 200, and "nothing waiting" (the copy already holds this log), both tell listeners which log the copy holds; the inbox acks the applied ids that log contains.
- **Skip reasons** are `in-log`, `overlap`, `open-sleep`, `open-breast`, `open-timer`, `unknown-type` (also a custom entry of the other mode than its type) and `invalid` (an entry the parser would refuse on the phone). Any open timer of the same kind skips a proposed one of that kind, whatever the times.
- **The toast** is a small status element of the inbox, not the unused `sonner` setup. With one or two entries it names them; with more it counts them.
- **Tests share one server.** Playwright runs `inbox.spec.ts` on the cloud copy's dev server (both flags on) instead of a third one, since two `next dev` servers cannot share this project's directory. The flags-off case is covered by the smoke tests and the unit tests.

## Considered options

### A. The assistant writes the snapshot (`PUT /api/backup`)

Rejected: that is a second writer. The next phone upload 409s and the parent gets the choice screen. ADR 0001 forbids a silent merge, so the bot cannot "just add a nap" this way.

### B. Reuse the email-link session

Rejected: `SameSite=Lax` and the Origin check on **PUT** exist so a third party cannot call `/api/backup`. A session in a bot would also let it sign out and delete the account. The assistant key is narrower on purpose.

### C. Review every item before it lands

Rejected as the default. Safe against a leaked key and against a bad transcription, but it turns a voice note into a filing task on the phone. A leaked key is limited by the hourly rate (section 2). An oversized single POST still asks on Conta (section 4). A wrong row has Desfazer, then the edit page.

### D. The assistant emails the parent a magic "add these rows" link

Rejected: the parent already has to open the app for the rows to become the log (the phone is the writer). A second inbox (email) does not remove that, and it puts health data in mail.

### E. Per-record sync, with the assistant as a device

Deferred with the rest of ADR 0001's sync. It would let the bot write records directly, and it brings every hazard on that checklist (revision gaps, echoes, parser caps). The inbox is the small door that does not require it.

### F. Let the assistant GET an item's status

Rejected for this version. It would tell the bot "applied" versus "skipped", but it is a new read surface on a health-shaped queue and the key is meant to be write-only. The parent sees the toast and Conta. The bot says "queued for the phone".

## Consequences

- **`commit(recipe)` and `/api/backup` do not change contract.** New code is an inbox store, tombstones, a rate window, a bearer POST, a session GET/ack, one recipe (`applyProposedEntry`), a small bookkeeping key, Conta controls for the key, and the toast. No recipe in `src/naptap/domain/log.ts` needs to start calling the network.
- **Product docs.** `PRODUCT.md`, `docs/prd/daybook-as-built.md` and `GLOSSARY.md` changed in the PR that shipped the inbox (step 4), not in the PR that proposed this ADR. User-facing words added then: **Assistente / Assistant**, **Chave do assistente / Assistant key**. The inbox is an implementation name; Conta can say "entradas do assistente" / "entries from the assistant". Still never "database" or "sync". **Save** still means written on this phone.
- **Operations.** Same as ADR 0001: no body logs, EU residency, deletion that actually deletes. A leaked key can enqueue at most 20 new items and 6 POSTs per hour until revoked; it cannot read the log. Revoke is the response. The 50-pending cap is a queue size, not a leak valve.
- **Testing** (when it is implemented). Pure functions, one case per row of the tables in sections 3 and 5, plus: **Flag off.** Every new route is 404. **Key scope.** A bearer request to `/api/backup` is 401; a session POST to `/api/inbox` is 401. **GET has no Origin check.** A session GET without `Origin` is 200, not 403. **Idempotent POST.** The same body twice stores one row; the same body after ack is `duplicate` and not pending. **Linked apply.** A linked phone pulls two items (breast 15 min, open sleep at 14:00 Lisbon), both land with those ids, a 200 upload then acks, the log is waiting, the next upload is a normal 200. **Not linked.** Items stay; the log does not change. **Open breast already running.** A finished "mamou 15 minutos" ending now is skipped and acked; the log still has one breast. **Duplicate of a hand-logged nap.** Overlap skip. **Undo.** Desfazer removes the applied ids and acks discarded; a later POST of the same id does not put them back. **409 then Restore.** Applied ids were not acked; after Restore they apply onto the restored log. **Clock skew.** An end 2 minutes ahead of the phone is applied as written; an end 20 minutes ahead stays pending. **Over-long note.** 3001 characters is 400, not a trim. **Rate limit.** A 21st new item in the hour is 429; a duplicate retry is not. **Batch confirm.** An 11-item POST waits on Conta; a later 2-item POST auto-applies. **Delete account.** Key, items, tombstones and rate window are gone; the phone's log still has what it already Saved. **Timezone.** `2026-10-24T14:00:00` is 400; `2026-10-24T14:00:00.000+01:00` applies as 13:00 UTC. The existing e2e smokes stay green with both flags off. A new e2e (flag on, second dev server, like `e2e/cloud.spec.ts`) covers: create key, POST two items with the key, open `/sky`, both rows visible after reload.
- **Rollout, one stacked PR per step:** (1) store, assistant key, rate window, tombstones, `POST /api/inbox`, GET/ack, flag, delete-account cleanup; (2) pull, `applyProposedEntry`, bookkeeping key, Web Lock, ack-after-upload; (3) Conta key UI, toast (including all-skip), per-batch confirm, the not-linked waiting line, recent outcomes; (4) product docs and glossary.

## Open questions

- The exact hourly numbers (6 POSTs / 20 items) can be tuned once a real host exists; the fact of a server-side hourly limit cannot.
- **Whether the assistant may later read a redacted type list** (event type ids and names, no entries) so it can post custom entries by name. That is a new read surface and needs its own decision. Until then custom items work only if the assistant already knows the `typeId`. Status-by-id for the key is rejected for this version (option F).
- The consent text in ADR 0001, including whether it must mention the assistant key. Hosting is Vercel + Neon, email is Resend, and auth stays in-house (ADR 0001, 26 October 2026). The inbox uses that same `ServerStore`.
