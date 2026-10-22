---
status: proposed
date: 2026-10-21
---

# Optional cloud copy: the phone stays the source of truth, a server database is a synced copy

NapTap keeps the whole Daybook log in `localStorage` and has no server data at all. We are adding a server database so a parent can restore the log after losing a phone, use it on more than one device, later share it with a second parent, and later build server-side features. We decided the database is an **optional, synced copy**: every Save still lands on the phone first, exactly as today. Signing in (email magic link) turns on a background sync of individual records with the server. Conflicts are settled per record by the order in which the server receives the writes. A parent who never signs in uses NapTap exactly as now. This reverses part of a product principle ("no account and no cloud copy"), so the reasons and the trade-offs are recorded here.

## Context

### What the app does today

- `src/daybook/store.tsx` holds the log in memory and exposes `commit(recipe)`. A recipe turns the whole `DaybookState` into the next one. `commitState` in `src/daybook/commit.ts` saves the next state and only publishes it if the save worked. That is how the product promise "a failed save changes nothing" is kept (`PRODUCT.md`, "The phone's log is the product").
- `saveDaybook` in `src/daybook/storage.ts` writes the whole state as one JSON document under `naptap.daybook.v1`. `loadDaybook` reads it back through `parseDaybook`, which repairs or drops anything invalid.
- Records already have the right identity for syncing: entries and event types get a client-generated `crypto.randomUUID()` (`newId` in `src/lib/entries.ts`). Two phones can create records offline without their ids colliding.
- Nothing about the log goes to the server. The server render is an empty, not-ready snapshot (`SERVER_SNAPSHOT`), so hydration can never mismatch.

### What the product docs say

- `PRODUCT.md`: "The history lives on this phone. There is no account and no cloud copy." It also lists "a second parent, accounts, and sync" as undecided.
- `docs/prd/daybook-as-built.md`: parents "don't want to create an account or send their baby's data to a server". Accounts, sign-in, cloud sync, backup and sharing are listed as out of scope.

### Why this is changing

The reasons, in order of weight:

1. **Backup and restore (the main reason).** Losing or replacing a phone loses the whole history today, and there is no export. For a log that a parent shows to a paediatrician, that is the biggest risk the product carries.
2. **The same parent on several devices** (phone and tablet, or a new phone next to the old one).
3. **Two parents sharing one log**, each on their own phone. `PRODUCT.md` still lists this as undecided. This ADR does not ship it, but the design must not block it.
4. **Server-side features later** (export, reports, reminders), which need the data on a server.

The principle behind "no account" still holds for many parents: no sign-up friction at 3am, and no baby data on a server they didn't ask for. So the account has to be optional.

### Constraints

- **Logging must never wait on the network.** Parents log one-handed in the dark, often on bad wifi. Starting a sleep has to feel as instant as it does now.
- **A failed save still changes nothing.** Upload problems must not weaken that guarantee or reuse the save-failed notice.
- **This is health data about a child.** Medicine doses, health notes and diaper changes probably count as "data concerning health" under GDPR Article 9, and the app's default market is Portugal. This needs explicit consent at sign-up, EU-region hosting, encryption in transit and at rest, a working account deletion and a data export. It needs a proper legal review before launch; this ADR only records the constraint.
- **Next.js 16 Server Actions** (from `node_modules/next/dist/docs/01-app/02-guides/server-actions.md`):
  - Every Server Action is a public POST endpoint and must check auth and validate its input itself.
  - Actions are sent one at a time per client.
  - The request body is capped at 1 MB by default.
  - Action IDs change between deploys and at least every 14 days. A tab still running an old build gets "Failed to find Server Action".

## Decision

### 1. The phone stays the source of truth; the server holds a synced copy

- `commit(recipe)` keeps its current contract: the recipe runs, `saveDaybook` writes to `localStorage`, and the change becomes visible only if that write worked. Nothing in the logging path awaits the network.
- Syncing is a separate step that runs afterwards in the background. It reads what has changed locally, sends it, and merges what other devices sent. A failed upload never rolls back a Save. It only leaves the change waiting to be sent.
- The format of `naptap.daybook.v1` does not change. Sync bookkeeping lives under its own key, `naptap.daybook.sync.v1`. A parent who never signs in therefore has the same bytes on disk as today, and removing sync would leave every log readable.

### 2. Signing in is optional

- Without sign-in, NapTap behaves exactly as today, including the e2e smoke tests.
- Sign-in uses an **email magic link**: no passwords, works on any phone, and recovery after losing a phone needs nothing but the inbox. That recovery is the main reason for this ADR, and it is why passkeys were not chosen first. The session is an `HttpOnly`, `Secure`, `SameSite=Lax` cookie.
- The auth library and the email sender are left to the hosting ADR (see Open questions).

### 3. What syncs and what doesn't

| Data | Syncs? | Why |
| --- | --- | --- |
| Entries | Yes, one record per entry | The log itself. |
| Event types | Yes, one record per type | Custom entries depend on them. |
| Baby profile | Yes, as **two records**, one per field, with the fixed ids `baby-name` and `baby-birthDate`. Each body is `{ "value": <string or null> }`; clearing a field stores `{ "value": null }` and is never a tombstone. | `BabyProfile` has no id of its own, and one body for both fields would let a name edit upload a stale birth date and clear it. |
| Locale (`pt` / `en`) | **No** | A device setting. Two parents may want different languages. |
| Sky theme | **No** | A device setting. |
| Legacy hint, dev sample, `/legacy` log (`naptap.v1`) | **No** | Not part of the Daybook log (see `GLOSSARY.md`). |

### 4. Server data model (vendor-neutral)

```text
account     (id, email, created_at)
daybook     (id, rev bigint, created_at)                       -- one shared log; rev is its change counter
membership  (daybook_id, account_id, role: owner|member, created_at)
record      (daybook_id, id text, kind: entry|event_type|baby,  -- text, not uuid: "baby-name" and "baby-birthDate" are fixed ids, and
                                                               -- newId() falls back to a non-UUID string
             body json NULL,                                   -- NULL = deleted (tombstone)
             rev bigint,                                       -- daybook.rev at the time of the write
             updated_at, updated_by_account,
             PRIMARY KEY (daybook_id, id))
device      (id uuid, daybook_id,
             last_seq bigint,                                  -- highest change seq applied from this device
             created_at,
             PRIMARY KEY (id, daybook_id))
```

- An account belongs to one daybook in this first version (one baby, as in `PRODUCT.md`). Memberships exist from day one so a second parent can be added without a migration.
- A device is one install of the app. Its id is made once and kept in `naptap.daybook.sync.v1`, across sign-outs and sign-ins, so the server can still recognise a replay after the parent signs in again. `last_seq` makes uploads safe to repeat (see Decision 5). The server creates the `(id, daybook_id)` row the first time it sees a member of that daybook use the id. The id is chosen by the client, and that is safe: it only lets a client skip its own repeated changes.
- Ids in `record.id` are validated on the server with the same rules the parser uses on the phone (`isId`): a non-empty string of limited length. The fixed ids `baby-name` and `baby-birthDate` pass, and only with `kind = baby`. The server rejects any other `kind` and `id` pair, so no entry or event type can take those ids.
- `body` stores the same JSON shape as an entry in `DaybookState`. The server checks it with the same `parseDaybook` rules that the phone uses, shared code imported on both sides. Because the shapes match, each entry kind does not need its own table, and a new field on an entry does not need a server migration.
- Deletes are tombstones (`body = NULL`) so other devices learn about them. Tombstones are hard-deleted only when the account or the daybook is deleted.

### 5. Sync protocol

**On the phone** (`naptap.daybook.sync.v1`):

- `deviceId`: this install's id, made once on first use and never changed or cleared by signing out or in. `seq` is never reset either.
- `daybookId`: the daybook this state was last synced with. If a sign-in lands on a different daybook (another account), the cursor and the outbox are discarded and the sign-in is treated as a first sign-in (Decision 7), so one account's queued changes are never uploaded into another's daybook.
- `cursor`: the highest `rev` this device has received from the server.
- `seq`: a counter that goes up by one for every local change.
- `outbox`: a map from record id to the `seq` of its latest local change, for changes the server has not confirmed yet. Only a commit the parent made fills it. After such a commit, the sync layer compares the previous state with the next one:
  - entries and event types are compared by id: each new or changed record gets `outbox[id] = ++seq`, and each missing one is queued as a tombstone the same way;
  - the baby profile is compared field by field, by value, because `BabyProfile` (`{ name, birthDate }`) has no id: a changed name sets `outbox["baby-name"] = ++seq`, and a changed birth date sets `outbox["baby-birthDate"] = ++seq`. An edit to one field never queues the other, so a phone that still holds an old birth date cannot upload it when it fixes the name. A baby record is never a tombstone.
  
  A record changed twice before an upload is sent once, with its latest body and its latest `seq`. No existing recipe in `src/daybook/log.ts` needs to change.

**One round trip** pushes the outbox and pulls everything newer than the cursor:

```text
POST /api/sync
→ { daybookId, deviceId, cursor,
    changes: [{ id, kind, body | null, seq }] }                 // lowest seq first, at most ~500 per call
← { cursor: newRev, ackSeq,
    changes: [{ id, kind, body | null, rev }] }                 // event types before entries
```

The phone reads each body from its current state at the moment it sends.

On the server, inside one transaction:

0. **Lock the daybook row first** (`SELECT ... FOR UPDATE` on Postgres; on SQLite, start the transaction with `BEGIN IMMEDIATE`, because a plain `BEGIN` only takes the write lock at the first write, after `rev` has been read). Rounds for one daybook then run strictly one after another. Without this lock, two phones could both read `rev` 10 and both write `rev` 11, and the phone whose response is saved first would move its cursor past the other's record, which every later pull would then skip.
1. Check the session, the membership, and that `deviceId` is a valid id. Create the `(deviceId, daybook)` device row if this is the first time the daybook sees it.
2. Validate each incoming body.
3. Skip each change with `seq <= device.last_seq`: it was already applied by an earlier request whose response was lost. Skip a change whose body equals the stored body, so it gets no new `rev`. Write every other change with `rev = ++daybook.rev`.
4. Set `device.last_seq` to the highest `seq` in the request, and return it as `ackSeq`.
5. Return every record with `rev > cursor`, and set the returned `cursor` to the `daybook.rev` read inside this same locked transaction. Because rounds are serialized and each commits before the next starts, every record with a `rev` at or below any cursor a phone holds is already visible to it, so no record can sit behind a cursor.

**Applying the response on the phone** saves through the same `saveDaybook` path as `commit()`, with two differences:

- **A pulled record is never queued for upload.** Applying the response is a remote change, not a parent's commit, so the outbox diff does not run on it. Without this rule, every record pulled from the other phone would be uploaded again a moment later, get a new `rev`, and could replace a correction the other phone made in that gap.
- **A pulled record never replaces a newer local change.** If the record's id is still in the outbox with a `seq` above `ackSeq` (the parent changed it again while the request was in flight), the pulled body is skipped and the local one stays. It goes out in the next round. The merge and this check read the current state in one synchronous step, so no commit can land between them.

Then, only if `saveDaybook` succeeds:

- the cursor advances;
- outbox entries with `seq <= ackSeq` are cleared;
- entries with a higher `seq` stay queued.

If the phone cannot save, nothing moves, and the next round repeats the exchange. That repeat is safe: the server skips the changes it already applied (`seq <= last_seq`), so a retry can never replace a newer write from another device.

**When sync runs** (only while the app is open, signed in and online):

- about 2 seconds after a successful commit, debounced;
- on `visibilitychange` to visible;
- on the `online` event;
- every couple of minutes while the app is visible.

**One round at a time per device.** These triggers can overlap (a debounced commit and a `visibilitychange`, or two open tabs, which share the same `localStorage` and so the same device). A late response from an older round could otherwise write an old body back after a newer round had already cleared the outbox, and the cursor would then sit past the correction so it is never pulled again. So:

- A round runs inside a Web Locks API lock (`navigator.locks.request("naptap.daybook.sync", …)`), held from building the request until its response is saved. That covers every tab of the app. A trigger that fires while a round runs sets a "run again" flag, and one more round starts when the lock is released.
- **The lock only covers sync rounds; it does not cover commits.** `commit()` is synchronous and cannot wait for a lock, so a parent's commit in another tab can land while a round is in flight. The rules for that are in the next paragraph.
- Every response is checked before it is applied. It is dropped unless the request's `cursor` is still the stored cursor. The stored cursor only moves when a response is saved, so a stale response can never be applied after a newer one. A dropped response costs nothing: the changes it confirmed are skipped on the server next time (`seq <= last_seq`), and its records come back in the next pull.

**Only one tab writes while sync is on.** Each tab keeps its own in-memory copy of the log and `saveDaybook` writes all of it, so two tabs already overwrite each other's commits today. `localStorage` has no compare-and-set, and the read, merge and `JSON.stringify` of the whole log can overlap another tab's write, so re-reading just before writing narrows the gap but cannot close it. Sync adds a second writer (the apply step) and a second key (the outbox), so the gap has to be closed, not narrowed. When a parent is signed in:

- **One active tab.** A tab must hold the Web Lock `naptap.daybook.active-tab` to commit or to run a sync round. It takes the lock when it opens. A tab that cannot get it opens read-only and shows "NapTap is open in another tab" with a **Use this tab** button. That button takes the lock with `steal: true`. The tab that lost it turns read-only at once, and a sync round it had in flight drops its response instead of applying it.
- **Tabs stay current.** `store.tsx` listens to the `storage` event for `naptap.daybook.v1` and `naptap.daybook.sync.v1` and reloads its in-memory copy. A read-only tab keeps showing the active tab's changes, and a tab that takes the lock starts from the latest saved state.
- **The outbox is written before the log.** A commit saves `naptap.daybook.sync.v1` first and `naptap.daybook.v1` second. A crash between the two leaves an outbox entry for a record that did not change, and uploading it is harmless (the server gives an unchanged body no new `rev`). The other order could leave a changed record with no outbox entry, which would never be uploaded.

A parent who is not signed in keeps today's behaviour, two tabs included. Giving everyone the one-active-tab rule would also fix that existing bug, and it is a separate product decision. Moving the log to IndexedDB (option F) would remove the need for the rule, because writes there are atomic per record.

There is no service worker or background sync in this version.

### 6. Conflicts: last arrival at the server wins, per record

- Two devices that change **the same record** before syncing: the server keeps the one it received last. The losing change is overwritten as a whole (records are not merged field by field).
- Phone clocks are never used to resolve a conflict. Times on entries only describe the baby's day, so a phone with a wrong clock cannot win or lose conflicts.

Concrete cases and what happens:

| Scenario | Result | Accepted because |
| --- | --- | --- |
| Both parents edit the note on the same feed while offline | The later upload wins; the other note is lost | Rare (same entry, same few minutes), and the loss is visible and easy to redo. |
| Parent A deletes an entry, parent B edits it, B's change arrives later | The entry comes back with B's edit | Bringing a record back is safer than losing it in a care log. |
| Both parents start a sleep offline | Two open sleeps after the merge | Both really happened as taps. The UI must show both so a parent can stop or delete one (see Consequences). |
| Each phone adds event types until together they pass 12 | More than 12 types after the merge | The limit applies when a parent creates a type, not when a merge arrives (see Consequences). |
| A deletes an event type (and its entries); B logs an entry of that type at the same time | B's entry reaches the server, but the phone hides it because its type is gone | The data is kept on the server and not destroyed. Bringing it back is a follow-up if it ever happens. |
| Both edit the same baby field (the name, say) | The later upload wins | One field, rarely edited. |
| One phone edits the name, the other the birth date | Both edits stay | They are separate records. |

### 7. First sign-in on a device

- **Empty phone, server has a log**: download it. This is the restore case, the main reason for the ADR.
- **Phone has a log, server is empty**: ask first, then upload in batches of about 500. The confirm screen says "Copy this phone's log to <email>?" and offers **Copy** or **Start empty** (which removes the log from this phone, after its own confirm). The first sign-in on the phone a parent has always used is this case.
- **Both have data**: combine them by id (the UUIDs make this safe). The baby profile is combined field by field, never replaced as a whole. For the name and for the birth date, a set value beats an empty one, so the phone's newly entered birth date survives a server profile that has only the name. When both sides have a value and they differ, the confirm screen shows both and the parent picks. The combined profile is then uploaded as a local change (it gets a `seq`). Event types with the same name from both sides stay duplicated, and the parent can remove one. Before combining, a confirm screen says what will happen.

**Nothing on the phone is ever uploaded without a confirm when the phone's `daybookId` does not match the daybook being signed in to.** That covers a first sign-in, and a sign-in to another account after signing out. Signing out leaves the log on the phone, so without this rule a parent who signs in with a second email would copy the first account's log into it. The confirm screen is the only way the log (and the changes queued in the old outbox, which are part of it) can move into another account.

### 8. Signing out and deleting the account

- **Signing out** stops sync and keeps the log on the phone ("the phone's log is the product"). If the outbox still has changes, the parent is warned that they were not copied yet. A separate, confirmed action removes the log from the phone.
- **Deleting the account** removes the account. If it was the daybook's last member, it also removes the daybook and every record and tombstone (a hard delete). The log on the phone stays.

### 9. Where the code goes, and Server Actions vs a Route Handler

```text
src/server/db.ts               import 'server-only'; the database client
src/server/auth.ts             import 'server-only'; session read/verify, magic-link tokens
src/server/daybook-dal.ts      import 'server-only'; every query; checks session + membership itself
src/server/account-actions.ts  'use server'; thin: request link, sign out, delete account, (later) invite
src/app/api/sync/route.ts      POST handler; thin: parse, call the DAL, return JSON
src/daybook/sync.ts            client sync engine; pure diff/merge functions (tested like commit.ts)
```

**Server Actions handle the account flows; a Route Handler handles sync.** Both are thin and call the same `server-only` data access layer. The reasons:

- **Account flows** are one-off form submissions from a page that was just loaded: requesting a link, signing out, deleting the account, inviting someone. That is what Server Actions are designed for: forms that work before JavaScript loads, built-in Origin/CSRF checks, and `updateTag`/`refresh` after the change.
- **Sync** runs in the background from a tab that may stay open for days. Three things make Server Actions a poor fit here:
  - Action IDs change between deploys (and at least every 14 days), so a long-open tab would start failing with "Failed to find Server Action" until it reloads.
  - Actions are sent one at a time per client, so a slow sync would hold up a sign-out tapped at the same moment.
  - A service worker cannot call a Server Action, and that closes the door on background sync later.
  
  A Route Handler gives sync a stable, versionable URL (`/api/sync`), plain JSON that is easy to test, and nothing tied to a particular build.
- **Price of the Route Handler**: it does not get the Origin check that Server Actions get. `/api/sync` must check `Origin` against `Host` itself, require `Content-Type: application/json`, and rely on the `SameSite=Lax` cookie.
- **Reads**: Server Components read through the same data access layer when a page needs server data (for example, Conta showing the signed-in email). The log itself is never rendered on the server. It stays client-only, as now, so hydration stays safe.

## Considered options

### A. The server is the source of truth (an online-first app)

Every commit becomes a Server Action, the UI uses `useOptimistic`, and the server holds the only real copy.

**Rejected:**

- Logging would depend on the network, which breaks the 3am constraint.
- Every commit path in `log.ts` and the screens would have to change.
- Using NapTap without an account would need a second storage path anyway.
- "A failed save changes nothing" would turn into "a failed request changes nothing", which a parent on bad wifi would hit all the time.

### B. Upload the whole log as one backup file

Upload the full `DaybookState` JSON after each Save and download it on restore. This is the smallest version that achieves backup.

**Rejected:**

- With two writers (a second device, or a second parent), each upload replaces the other device's work completely, and a new install's empty log could replace the real one.
- It covers the main reason but blocks the other three, and the parent asked for all four.
- Uploads would grow with the whole history rather than with each change.

### C. A CRDT library or a sync product (Automerge, Yjs, Replicache/Zero, ElectricSQL, PowerSync)

**Rejected for now:**

- These add a large dependency and lock-in to a vendor or format in exchange for merging field by field, which a log of small, mostly append-only records does not need.
- Record-level last-arrival-wins handles the realistic conflicts listed above.
- The protocol here is about two endpoints and a few pure functions. It can be replaced later because the local format does not change.

### D. Server Actions for sync too

This would be the simplest-looking Next.js code. It is rejected for the reasons in Decision 9 (action IDs changing between deploys, one-at-a-time sending, no service worker).

### E. End-to-end encryption

The server would hold only ciphertext, which keeps the spirit of "don't send my baby's data to a server".

**Rejected for this version:**

- With magic-link sign-in, losing the phone loses the key, which defeats the main reason for this ADR (restore after loss).
- It also rules out the server-side features in reason 4.
- It is worth reopening if parents ask for it. It would need a recovery phrase and a new ADR.

### F. Move local storage to IndexedDB now

**Deferred, but it would remove the one-active-tab rule.** A heavy year of logging is roughly 1–2 MB of JSON, well under the usual `localStorage` limit. Apart from the one-active-tab rule, the sync design does not depend on where the phone stores data, so this can change later on its own.

## Consequences

### Changes needed before sync can be correct (do these first, with no server)

- **`parseEventTypes` (`src/daybook/storage.ts`) stops at 12 types.** After a merge that combines more than 12, it would silently drop the extra types and then every custom entry that uses them (`parseEntry` rejects entries whose type is unknown). The 12-type limit must move to type creation, and the parser must accept more.
- **`parseCustom` drops custom entries whose type is unknown, and that would lose data on the next load.** Keeping an entry in the merge is not enough: the parser runs again at every load, drops the entry, and the cursor has already moved past its `rev`, so a later pull brings the type but never the entry again. `parseCustom` must instead keep an entry whose `typeId` has no matching type, checking only its shape (it has `at`, or `startedAt` and `endedAt`). The screens ignore entries whose type is missing, through one shared selector, until the type arrives. Ordering event types before entries in a response helps, but it only covers one response, so it is not relied on.
- **"At most one open sleep / one open breast" is enforced only when a parent taps** (`openSleep` and the start functions in `src/daybook/log.ts`). After a merge, two open timers of the same kind can exist. Every screen that assumes there is only one (Início's state card, the circles, Dia's live card, the stop buttons) must be checked so that it shows each open timer and lets the parent stop or delete it, rather than hiding one.
- **`store.tsx` must follow the other tabs, and refuse commits from a read-only tab.** It does not listen to `storage` events today, and any tab can commit. While signed in, only the tab holding the `naptap.daybook.active-tab` lock may commit (Decision 5), and the others show the read-only notice. This needs a small screen, a string in both locales, and a `commit()` that returns `false` in a read-only tab.
- **Removing an event type** must send a tombstone for the type and for each of its custom entries. The diff by id handles this as long as the removal happens inside a single commit, which it already does.

### Product and docs

- `PRODUCT.md` ("no account and no cloud copy") and `docs/prd/daybook-as-built.md` (out of scope: accounts, sync, backup, sharing) must be updated in the same PR that ships sign-in. `PRODUCT.md` wins over this ADR until then.
- **A name clash in `GLOSSARY.md`:** **Account** already names the Conta screen. The sign-in identity needs a different term, and the word-choice rules already ban "database" and "sync" in user-facing text. Proposed user-facing terms, to add to the glossary when the feature exists:
  - **Cópia na nuvem / Cloud copy** (`PRODUCT.md` already uses "cloud copy");
  - **Entrar / Sign in**.
- **Save** keeps its glossary meaning (written on this phone). A failed upload never shows the save-failed notice. Conta shows a quiet status instead ("Copied at 14:32", or "3 changes waiting"), with no toasts, in line with the no-toast rule for one-tap logs.

### Operations

- Each Server Action request is capped at 1 MB, and sync batches of about 500 records stay well under that. For self-hosting with more than one instance, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` must be kept stable.
- The server must never log request bodies (health data).
- Data export (GDPR Article 20, and the first server-side feature) can be built directly from `record` rows.
- Hosting needs a database, an email sender for magic links, and EU data residency.

### Testing

- The diff, merge and outbox logic in `src/daybook/sync.ts` are pure functions, tested with vitest like `commit.ts`. They get one test per row of the conflict table in Decision 6, plus these for the sync rules:
  - **Edit while a request is in flight.** Note "A" is sent, the parent changes it to "B", and the response echoes "A". Expected: "B" stays and is sent in the next round.
  - **No echo.** Phone B pulls a diaper from phone A. Expected: B's outbox stays empty and the record gets no new `rev`.
  - **Lost response.** Phone A's upload is applied but the response is lost, then phone B edits the same record, then A retries. Expected: the server skips A's change and B's edit stays.
  - **Late response.** Round 1 is in flight, round 2 confirms a dose correction, then round 1's response arrives. Expected: round 1's response is dropped (its cursor is stale) and the correction stays.
  - **Replay after sign-in.** Phone A uploads a dose and loses the response, phone B corrects it, A signs out and in again. Expected: A keeps its `deviceId`, the server skips the replayed change, and B's correction stays.
  - **Another account.** A phone signs in to a different account than before. Expected: the old outbox and cursor are discarded, and nothing is uploaded into the new daybook until the first sign-in combine.
  - **Two tabs.** Tab 2 opens while tab 1 holds the lock. Expected: tab 2 is read-only and its commit returns `false`. After **Use this tab**, tab 1 is read-only, its in-flight round is dropped, and a dose saved in tab 2 is in `localStorage` and in the outbox.
  - **Two phones at once.** Both phones' rounds start together. Expected: they run one after the other, the revs are 11 and 12 with no repeat, and each phone's next pull includes the other's record.
  - **Another account, empty server.** A phone with a log signs in to an empty daybook that is not its own. Expected: nothing is uploaded until the parent confirms **Copy**; **Start empty** removes the log.
  - **Entry before its type.** A custom entry arrives before its event type, and the app reloads. Expected: the entry is still in the log and hidden; once the type arrives it shows.
  - **Baby ids.** The two baby records are stored with ids `baby-name` and `baby-birthDate`. Expected: both inserts succeed, and an entry with either id is rejected.
  - **Baby profile edit.** After the first upload, the parent sets the birth date. Expected: only `outbox["baby-birthDate"]` gets a `seq`, and a restore on a new phone has the birth date.
  - **Name edit keeps the birth date.** Phone A syncs a birth date; phone B, still holding no birth date, fixes the name. Expected: only the name is uploaded, and the birth date stays set on the server and on both phones.
  - **First sign-in, partial profiles.** The phone has the birth date and the server has the name. Expected: the combined profile has both.
- The data access layer is tested against a real database in CI once the vendor is chosen.
- The existing e2e smoke tests must keep passing unchanged. They are the proof that a parent who never signs in sees no change. A new e2e test covers sign-in → log → a fresh browser context restores the entry.

### Rollout, one stacked PR per step

1. Make the phone sync-ready, with no server: the parser fixes above, plus the outbox and diff under `naptap.daybook.sync.v1`. No visible change.
2. Server, magic-link sign-in, `/api/sync`, backup and restore for one parent. This covers the main reason.
3. More than one device for the same account. This mostly falls out of step 2; it adds the "both have data" combine screen.
4. Invite a second parent (a membership with role `member`). It needs its own decision on invitations.
5. Server-side features, export first.

## Open questions (each gets its own ADR or issue)

- **Hosting and database vendor.** Hard requirements: EU region, Postgres or SQLite with transactions, and an email sender. Candidates: Vercel with Neon, Supabase, or a VPS with SQLite.
- **Auth library** for magic links and sessions, or a small one written in-house on top of the data access layer.
- **How a second parent joins**: invite link or code, and what happens to their own existing log.
- **Consent text, privacy notice and data retention**, after a legal review of the health-data constraint.
- **Whether to switch to IndexedDB** if logs approach the `localStorage` limit.
