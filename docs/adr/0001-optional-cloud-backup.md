---
status: accepted, implemented and closed on 6 November 2026
date: 2026-10-21
---

# Optional cloud backup: the phone stays the source of truth, the server keeps one snapshot

NapTap keeps the whole Daybook log in `localStorage` and nothing on a server. We are adding an **optional cloud backup**: a parent can sign in (email magic link), and NapTap then uploads a snapshot of the log in the background and can restore it on a new phone. Every Save still lands on the phone first, exactly as today. The server holds **one snapshot per account**, written by **one device at a time**, and it never merges. A second device, or a restore over existing data, is always the parent's explicit choice. A parent who never signs in uses NapTap exactly as now. This reverses part of a product principle ("no account and no cloud copy"), so the reasons and trade-offs are recorded here.

Sync between devices or parents (per-record merging) is **out of scope** and deferred to a later ADR. An earlier draft of this ADR specified it. Review of that draft found a series of real hazards, kept as a checklist under "Deferred" below, and showed it was far more than the main reason needs.

## Context

### What the app does today

- `src/naptap/storage/store.tsx` holds the log in memory and exposes `commit(recipe)`. `commitState` in `src/naptap/storage/commit.ts` saves the next state and only publishes it if the save worked. That is how the product promise "a failed save changes nothing" is kept.
- `saveLog` in `src/naptap/storage/storage.ts` writes the whole state as one JSON document under `naptap.daybook.v1`. `loadLog` reads it back through `parseLog`, which repairs or drops anything invalid.
- Nothing about the log goes to a server. The server render is an empty, not-ready snapshot (`SERVER_SNAPSHOT`), so hydration can never mismatch.

### What the product docs said (before this change)

- `PRODUCT.md`: "The history lives on this phone. There is no account and no cloud copy." It lists "a second parent, accounts, and sync" as undecided.
- `docs/prd/daybook-as-built.md`: parents "don't want to create an account or send their baby's data to a server". Accounts, sign-in, cloud sync, backup and sharing are out of scope.

### Why this is changing

The main reason is **backup and restore**. Losing or replacing a phone loses the whole history today, and there is no export. For a log a parent shows to a paediatrician, that is the biggest risk the product carries. Using NapTap on several devices, sharing with a second parent, and server-side features (export, reports, reminders) are real but later reasons, and this ADR must not block them.

The reasons for "no account" still hold for many parents: no sign-up at 3am, and no baby data on a server they didn't ask for. So the account has to be optional.

### Constraints

- **Logging never waits on the network.** Parents log one-handed in the dark, often on bad wifi.
- **A failed save still changes nothing.** An upload problem must not weaken that, and must not reuse the save-failed notice.
- **This is health data about a child.** Medicine doses, health notes and diaper changes probably count as "data concerning health" under GDPR Article 9, and the default market is Portugal. That needs explicit consent at sign-up, EU-region hosting, encryption in transit and at rest, working account deletion and a data export. It needed a legal review before launch. This ADR only records the constraint. *(Update, 6 November 2026: the maintainer removed the review as a condition for launch. It was not done; see "Closing note".)*
- **Next.js 16 Server Actions** (`node_modules/next/dist/docs/01-app/02-guides/server-actions.md`) are public POST endpoints that must check auth themselves, are sent one at a time per client, are capped at 1 MB by default, and get new action IDs on every deploy and at least every 14 days (a tab running an old build gets "Failed to find Server Action").

## Decision

### 1. The phone stays the source of truth

- `commit(recipe)` keeps its contract: the recipe runs, `saveLog` writes to `localStorage`, and the change is visible only if that write worked. Nothing in the logging path awaits the network, and no recipe in `src/naptap/domain/log.ts` changes.
- The format of `naptap.daybook.v1` does not change. Backup bookkeeping lives under its own key, `naptap.daybook.backup.v1`. A parent who never signs in has the same bytes on disk as today.

### 2. Signing in is optional, by email code *(updated from magic link, 12 December 2026)*

- Without sign-in, NapTap behaves exactly as today, including the e2e smoke tests.
- Originally built as an email magic link; switched on 12 December 2026 to an **in-app 6-digit one-time email code** so installed Home Screen web apps (especially on iOS, where `https://` links from Mail always open Safari with separate cookies and `localStorage`) complete sign-in directly inside NapTap without leaving the app. No password is needed, and recovery after losing a phone still needs only the inbox. The session is an `HttpOnly`, `Secure`, `SameSite=Lax` cookie.
- The auth library, the email sender and the host are left to later decisions (see Open questions).

### 3. What the snapshot holds

> **Changed by [ADR 0008](0008-baby-profile-stays-on-the-phone.md):** the snapshot and a restore no longer carry the baby profile. Read "the baby profile" below, and in the consequences, as left out.

The baby profile, the event types and the entries, in the shape `parseLog` reads. **Locale and sky theme are not included**, because they are settings of a device. That has two consequences. First, the snapshot and its hash are built from those three fields only, so changing the language does not make the log count as waiting. Second, a restore must not replace the whole state: it reads the snapshot through `parseLog` (which would default the missing settings to `pt` and `auto`), then copies **only** the baby profile, event types and entries onto the phone's current state, which keeps its own language and sky. The legacy hint, the dev sample and the `/legacy` log (`naptap.v1`) are not part of the Daybook log either (see `GLOSSARY.md`).

### 4. Server model

```text
account (id, email, created_at)
backup  (account_id PRIMARY KEY, version bigint, body_hash, body, updated_at)
```

One row per account. `body` is the snapshot JSON, checked on upload with the same `parseLog` rules the phone uses. A heavy year of logging is roughly 1–2 MB of JSON (about a tenth of that compressed), which is over the 1 MB Server Action limit. This is one reason uploads go through a Route Handler.

### 5. One writer at a time: upload with a base version

The phone keeps, under `naptap.daybook.backup.v1`: the `accountId` it is **linked** to, the `version` of the last snapshot it uploaded or restored, `uploadedHash`, the hash of that snapshot's contents, and `pending`, the `{ hash, baseVersion }` of an upload that has been sent and not yet answered. The log counts as **waiting** when its current hash differs from `uploadedHash`. There is no change queue, so there is nothing to keep in step with the log.

**A phone is linked only after the parent has answered the confirm in section 6** (Copy, Start empty, Restore, or Keep). Signing in alone does not link it, and **no upload runs until it is linked**, whatever triggers it (a commit, the foreground, the timer). Signing in to another account unlinks the phone again.

```text
PUT /api/backup   { baseVersion, hash, body }
  200 { version }              stored: the snapshot was at baseVersion (compare-and-set),
                               or its hash already equals this body's hash (a repeat of the same body)
  409 { version, summary }     the snapshot moved since baseVersion; nothing is stored
GET /api/backup               the current snapshot, its version, its hash and a summary (entry count, latest entry date)
```

- **When it uploads** (signed in, online, app open): as soon as a commit changes the log, and when the app comes back to the foreground. *(Update, 1 November 2026: this was "about 10 seconds after the last commit, at most once a minute". It is now at once: commits of one tick go in one upload, and a change while an upload is out sends one more after it, so a burst of taps is at most two uploads in a row.)* Each upload reads the log from `localStorage`, not from memory, and runs under a Web Lock (`naptap.daybook.backup`), so two tabs of one phone never upload at once. Waiting changes are shown as a quiet status on **Conta** ("Copied at 14:32" or "changes waiting"), never as a toast, in line with the one-tap rule.
- **A failed upload never rolls back a Save.** The log stays waiting and the next trigger tries again.
- **A response that was lost is settled before anything new is sent.** The phone writes `pending` before it sends, and clears it when any answer (200 or 409) arrives. If the app finds `pending` still set (the response was lost), the next upload first does a `GET /api/backup` and compares: if the server's `hash` equals `pending.hash`, the earlier upload landed, so the phone adopts the server's `version` and that hash and clears `pending`; if the server's `version` still equals `pending.baseVersion`, it did not land, so the phone clears `pending`; otherwise the snapshot moved for another reason and the parent gets the choice screen. Only then does the phone send its newer log, from the adopted version. A parent who logged a dose in between therefore never meets a choice screen, and a restore never writes the old snapshot over that dose. Because `pending` is always settled first, a 409 on a normal upload always means another device uploaded, and then it is a choice, never a merge (see section 6).
- Uploads and restores go through a **Route Handler**, not a Server Action: action IDs change on every deploy (a tab open for days would start failing), actions are sent one at a time, and the 1 MB cap is too small. `/api/backup` must check `Origin` against `Host`, require `Content-Type: application/json`, and rely on the `SameSite=Lax` cookie, since it does not get the Origin check Server Actions get. Account flows (request a link, sign out, delete the account) are **Server Actions**, which fit one-off form submissions. Both call a `server-only` data access layer.

### 6. When the phone and the server disagree

The phone and the server never merge. When both have a log and they do not share a lineage, the parent chooses, on a screen that shows each side's entry count and latest entry date:

- **Keep this phone's log**: replace the backup with it (needs a confirm that the backup will be overwritten). The choice screen remembers the backup's version it described; if the backup has moved on by the time of the tap (another device uploaded), nothing is replaced, and the screen is shown again with the newer backup and a notice.
- **Restore the backup**: replace this phone's log with it (needs a confirm that the phone's log will be replaced).

The cases:

| Case | What happens |
| --- | --- |
| Signs in; the phone has a log; the server has none | Ask "Copy this phone's log to <email>?" with **Copy** or **Start empty**. Nothing is uploaded before the answer. **Copy** uploads and links the phone. **Start empty** removes the log from this phone (after its own confirm) and links it with the empty log's hash, so the next Save uploads the new log, not the old one. |
| Signs in; the phone is empty; the server has a backup | **Restore** at once, without asking: nothing on the phone is at stake. This is the new-phone case, the main reason for the ADR. *(Update, 1 November 2026: this was an offer with a Restore button.)* The phone is read again at write time, under the backup and inbox locks; a log the parent made meanwhile is never replaced and the choice screen is shown instead. A backup the phone cannot read leaves the offer, with its button as the retry. Conta says "Log restored from the cloud copy." |
| Signs in; both have data, and the phone has no stored version for this account (it never uploaded or restored) | The choice screen above. |
| A second device uploaded since this one's last upload (a 409) | The choice screen above. A device never overwrites a newer snapshot silently. |
| The phone signs in to a different account than the one in `naptap.daybook.backup.v1` | Treated as a first sign-in: the link, the version and the hash are discarded, the phone is unlinked, and the log is copied only after the confirm. Signing out leaves the log on the phone, so without this a second email would silently receive the first account's log. |

### 7. Signing out and deleting the account

- **Signing out** stops uploads and keeps the log on the phone ("the phone's log is the product"). If the log is waiting, the parent is warned that the newest changes are not copied. A separate, confirmed action removes the log from the phone.
- **Deleting the account** removes the account and its snapshot. The log on the phone stays.

## Implemented

Shipped as five stacked PRs, in the order of the rollout in "Consequences". It stays **off by default**: a build must set `NEXT_PUBLIC_CLOUD_BACKUP=1` (`src/backup/flag.ts`), and with the flag off every new route returns 404 and the phone behaves as before.

1. **Server** (`src/server/`, `src/backup/server/`, `src/backup/actions.ts`, `src/app/api/{backup,session}/route.ts`; originally also `auth/verify` before the 12 December 2026 move to in-app 6-digit codes): email-code sign-in, the `naptap_session` cookie, and `PUT`/`GET /api/backup` with the Origin, Content-Type, size and `parseLog` checks and the compare-and-set. The store (`server/store.ts`) runs over a persistence layer; `server/index.ts` is the one place that picks it. *(Update, 26 October 2026 & 12 December 2026: `getStore()` uses Neon Postgres when `DATABASE_URL` is set, otherwise the JSON file (`NAPTAP_BACKUP_DEV_FILE`, default `.data/backup-dev.json`) for local development. A memory persistence exists for tests. `getMailer()` uses Resend when both `RESEND_API_KEY` and `NAPTAP_EMAIL_FROM` are set; otherwise the console mailer prints the code in development — and appends it to `NAPTAP_BACKUP_OUTBOX_FILE` when set, for the e2e test — and in production it sends nothing and does not log the code.)*
2. **Upload loop** (`src/backup/{snapshot,record,upload,scheduler,client,use-cloud-copy}.ts`, `cloud-copy.tsx`): the snapshot and its hash, `naptap.daybook.backup.v1`, the base-version upload with `pending` settled first, the upload timing (10 s and once a minute then; at once since 1 November 2026) under a Web Lock, the quiet status on Conta, and `store.tsx` following `storage` events.
3. **Restore and the choice screens** (`src/backup/{link,restore}.ts`, `use-cloud-copy.ts`, `cloud-copy.tsx`): the cases in section 6 as `planLink`, Restore keeping the phone's language and sky (`restoreInto`), Start empty, Keep this phone's log, and a different account unlinking the phone. `e2e/cloud.spec.ts` runs sign in, log and restore on a fresh phone against a second dev server with the flag on; the dev mailer writes links to `NAPTAP_BACKUP_OUTBOX_FILE` for it.
4. **Account deletion** (`deleteAccountAction` in `src/backup/actions.ts`): a confirmed action on Conta that removes the account and its snapshot (`deleteAccount` in the store), ends the session, unlinks the phone and keeps the phone's log.
5. **Docs**: `PRODUCT.md`, `docs/prd/daybook-as-built.md` and `GLOSSARY.md`.

Hosting, the database and the email sender are now chosen (see "Open questions" and the 26 October update). The legal review of the consent text for health data (the text and the opt-in exist, see the 30 October update) no longer gates the flag, since 6 November 2026 (see "Closing note"). The classic app at `/` has no cloud copy group; it lives on `/sky`. *(Update, 25 October 2026: the classic app and Legacy NapTap were removed and the Sky app now is `/`, so the cloud copy group is on the home page. `/sky` redirects to `/`, and sign-in links return to `/`.)*

*(Update, 26 October 2026 — production hosting.)* Vercel hosts the app. Neon Postgres is the store (`DATABASE_URL`, schema in `migrations/`, `npm run migrate`). Resend sends the sign-in email (`RESEND_API_KEY`, `NAPTAP_EMAIL_FROM`). Auth stays the in-house magic-link layer over that store.

Expiry works in two places, and they are not the same. **Inbox items and tombstones** are swept on access for the account being used (ADR 0002, section 7). **A login token is deleted when it is presented, and a session that has expired is refused when presented; neither is swept on access.** Every other expired token and session, for every account, is removed by a daily Vercel Cron at `GET /api/cron/cleanup` (`CRON_SECRET`), which also drops old cooldown rows, rate stamps, sign-in attempts, tombstones and expiry notices. The cron is Production-only, and a missing secret shows up as a failing job.

**What this ADR did not anticipate**, decided while building the Postgres store:

- **EU residency has three parts, not one.** The database region (Neon, Frankfurt, checked in the Neon console, not trusted from the Marketplace default), the **Vercel Functions region** (`"regions": ["fra1"]` in `vercel.json`; the default is a US region, which would process the data outside the EU and cross the Atlantic on every query), and the **Resend region** for the domain (an EU region; tracking off, so the link is never rewritten through a third party's redirect host). `DATABASE_URL` goes to Production only; Preview deployments get a Neon branch.
- **Neon autosuspend against the 60 s inbox pull.** By default a Neon compute suspends after about five minutes without queries and the next request pays a cold start. A phone with the app open pulls every 60 s, so the compute stays awake for as long as a phone is open, and a pull must not write: `listInbox` is a read unless an item is overdue, `accountForSession` is one statement, and post and ack write only the rows they change.
- **Serverless pool and timeout rules.** One instance serves many requests and is frozen between them, so the Postgres store has no in-process queue (row locks decide, across instances too); the pool is small (`max` 5, 5 s idle, 5 s to connect, an `error` listener, `attachDatabasePool`); every transaction starts with `statement_timeout` and `lock_timeout` set locally (the pooled endpoint accepts no startup options); the cron sweeps one account per short transaction instead of one long one, and stops after 40 s inside a `maxDuration` of 60 s.
- **`link_requests` retention.** The sign-in cooldown is keyed by the SHA-256 of the lowercased address, not the address; `deleteAccount` removes its row, and the cron drops rows older than an hour. A deletion that leaves the email behind is not a deletion. The hash is unsalted, so it can still be checked against a known address; a keyed hash (HMAC with a server secret) would close that, and is not done.
- **What deletion does not reach.** After `deleteAccount` no table of the database holds a row for the account (a test checks every table). The address and the sign-in codes can still exist outside our tables: in Neon's point-in-time history window and in Resend's record of sent mail (since 12 December 2026 codes are entered in-app via a Server Action, so no credential appears in request URLs). The privacy notice must say so, and the Neon history window and the Resend log retention should be set as short as the plans allow.
- **Sign-in abuse limits** (issue #77; updated 12 December 2026 for 6-digit codes). Beyond the 30 s cooldown per address, `requestSignInCode` counts every valid request against two limits before it looks at the address: 10 per hour per network, and 30 per hour and 100 per day for the whole app (`SIGN_IN_LIMITS` in `tokens.ts`; the daily figure is the Resend free plan's, so raise them with the plan). They are checked before the cooldown and count a repeat too, so the answer never depends on the address (except when the account is currently in a 5-minute wrong-code lockout, which answers `locked` honestly rather than pretending a new email was sent): a refused request says `rate-limited` for any address, and the screen shows one message ("too many sign-in requests right now"), whichever limit it was. A refused request is not recorded, so a flood does not extend its own wait and the table never holds more than the daily cap. A request whose code could not be sent (no sender, a mailer or database error) gives its slot back, as it frees the address's cooldown, so a broken mailer cannot lock parents out of retrying. Once a new code email succeeds, older live codes for that account are deleted (`deleteOtherSignInCodes`), so only the latest code stays active while a failed send preserves the existing one. The network is the IPv4 address or the IPv6 /64, read from `x-vercel-forwarded-for`, then `x-real-ip`, then the last entry of `x-forwarded-for` (`client-ip.ts`); on Vercel the platform sets the first two, so a client cannot choose its bucket. A request with no readable address shares one bucket. The count lives in Postgres (`signin_attempts`, taken under a lock so concurrent requests cannot pass the cap) and in the same stores as the rest, rather than in Vercel's firewall: a Server Action posts to the page's own URL, which a path rule cannot tell from other requests to that page, and a dashboard rule is outside the repo, so no test would cover it or the message the screen shows. Rows hold a SHA-256 of the network, not the address. A row is removed once it is a day old, by the next sign-in attempt or by the daily cleanup (`17 4 * * *`), whichever comes first, so with no attempt in between it can stay up to two days; the privacy note says so. As with the email cooldown the hash is unsalted, and an IPv4 address is a small space, so treat the rows as personal data for as long as they are kept. The cap for the whole app is also an outage switch: anyone who can send 30 requests an hour from enough networks can stop sign-ins for everyone, and the log says `sign-in email cap reached` when it happens.
- **In-app 6-digit code, lockout cycle, and CSRF** *(Update, 12 December 2026: replaces the `/sign-in` confirm page and `POST /api/auth/verify` route.)* Mail security gateways cannot spend a 6-digit code, and installed iOS Home Screen web apps never leave standalone mode to Safari. The 6-digit code is hashed bound to `accountId` (`code:<accountId>:<code>`, using HMAC-SHA256 when `NAPTAP_CODE_PEPPER` is set so a database read alone cannot brute-force the 6-digit space offline; production warns once if unset, and rotating the pepper invalidates currently live codes, at most 15 minutes' worth), stored in `login_tokens`, valid for 15 minutes, and single-use. `verifySignInCode` is a Server Action (so login CSRF relies on Next.js's built-in Server Action Origin check), capped per network at 30 attempts per hour (`signin_verify_attempts`, swept after an hour), and consumes the code, records consent, and creates the session atomically in one Postgres transaction so a database failure never spends a code without signing the parent in. Wrong guesses serialize on a per-account row in `signin_code_locks` (leaving `accounts` unlocked so wrong guesses never wait on inbox or backup transactions; `deleteAccount` locks `signin_code_locks` before `accounts` so concurrent sign-in and deletion share one lock order and cannot deadlock): **5 wrong tries** lock code sign-in and new code requests for **5 minutes** and reset `attempts` to `0`, so after 5 minutes the parent gets another round of 5 tries while the code is live (chosen explicitly by the maintainer; trade-off: someone who knows an address can trigger a 5-minute lock by requesting a code and sending 5 wrong guesses, mitigated by the per-network verify cap and surfaced to the operator by counting `signin.verify code-locked` as a daily-report failure).
- **`NAPTAP_PUBLIC_URL` is required in production.** The privacy note URL in the sign-in email is never built from a request header; without the variable, requesting a code answers "unavailable". A Vercel Preview without it uses its branch's own address (`VERCEL_BRANCH_URL`), which the platform sets.
- **Expiry notices have a 30-day life** in Postgres (ADR 0002, section 7).

The operator must create the Neon project in an EU region and verify it; the Marketplace integration does not pick the region by itself.

### Consent (issue #79, 30 October 2026)

- **The note** is `/privacidade` (`src/backup/privacy-note.ts`, pt-PT): who is responsible and how to reach them, what is stored (the address, the log with its health notes and medicine doses, assistant items, the session cookie), why (restoring the log; consent is the basis), where (Neon in Frankfurt, Vercel functions in `fra1`, Resend in an EU region), for how long, how to delete, what deletion does not reach (the last bullet of "Implemented"), the rights, and the CNPD. It answers 404 while `NEXT_PUBLIC_CLOUD_BACKUP` is off, like the other cloud pages. Its figures (link and session lifetimes) are the code's constants. A test reads every word for pt-PT, and checks its date against `CONSENT_VERSION`.
- **The opt-in** is a checkbox on the sign-in form in Conta, unticked, with a link to the note that opens in another tab (the address typed is not lost). Without it nothing is sent: the form says so, and the server answers `consent-required` before it reads the address, spends the send budget or stores anything.
- **The record** is on the account: `consent_version` and `consented_at` (migration 003). The form sends the version it showed (`CONSENT_VERSION`) and the server refuses any other, so a tab showing an older note cannot agree to the current one. The version rides with the sign-in code (`login_tokens.consent_version`) and reaches the account only when the code is used, in the same transaction that spends it and creates the session. Someone who types another person's address records nothing for them, and an account whose code was never used has no consent on record. A later sign-in with no consent never takes it back. *(Update, 31 October 2026: requesting a code still creates the account row, so the daily cleanup deletes an account that has no consent on record, is over an hour old and holds nothing (no live code, session, backup or assistant data). An address typed by someone else is kept for about a day and an hour: the hour plus the daily run. A run that fails leaves it for the next day's, and a code requested within 15 minutes before a run holds it to the run after.)*
- **No upload without it.** `PUT /api/backup` answers `403 consent-required` for an account with no consent on record, whatever the phone sends. The phone shows its usual "could not copy" line for it; no screen reaches that state, because the form asks first. The explicit "Copiar" step after sign-in stays.
- **A new version** (`CONSENT_VERSION`) is for a change to what is stored, where or for how long. As built, an account that agreed to an older version keeps uploading and is asked again at its next sign-in; making the server refuse until it agrees to the current one is not built.
- **Deleting the account** removes the consent with it (the columns are on `accounts`).
- *(Update, 4 November 2026: version `2026-11-04`.)* A read of the note against GDPR Articles 7, 9 and 13, ahead of the lawyer's review, changed it: the parent declares parental responsibility for the child, on the checkbox and in the note (the data is mostly the child's); Neon, Vercel and Resend are named as processors under a data processing agreement, and as US companies whose access from outside the EU rests on the EU-US Data Privacy Framework or standard contractual clauses; the rights list gains restriction, and the note says the copy is optional, that there is no automated decision-making, and how a request is tied to the account's address. The network hash is no longer called irreversible: unsalted, an IPv4 address can be checked against it. `src/guards/copy.test.ts` pins each point. Still open for the lawyer: whether a postal address must be given, whether the declaration is enough for the child's data, the DPIA, and whether Vercel's Hobby plan fits a service for other people's health data.
- **Not built:** a data export. The note says copies are sent on request to the address it names; Article 20 is met by hand until the app exports by itself. The note also makes no claim about the Neon history window or Resend's log retention beyond "a short period they set"; ADR 0001 asks for both to be set as short as the plans allow, which is a go-live step (issue #78), as are the EU region on the Resend domain and click tracking off, both of which the note states.

## Considered options

### A. The server is the source of truth

Every commit becomes a Server Action and the UI uses `useOptimistic`. Rejected: logging would depend on the network, which breaks the 3am constraint; every commit path in `log.ts` and the screens would change; and an account-less NapTap would need a second storage path anyway.

### B. Per-record sync between devices and parents

Merge individual records by id, with tombstones, a change queue and revisions. This is the right shape for several devices or two parents, and it was fully drafted in an earlier version of this ADR. **Deferred, not rejected.** It is much more than backup needs, the review of that draft found a hazard in each round, and it should be designed once it has a real use (a second device or parent) and after the snapshot backup exists. See "Deferred".

### C. A CRDT library or a sync product (Automerge, Yjs, Replicache, ElectricSQL, PowerSync)

Rejected for now: a large dependency and vendor lock-in, for merging that one-writer backup does not need.

### D. End-to-end encryption

Would keep the server blind to the data, in the spirit of "don't send my baby's data to a server". Rejected for this version: with magic-link sign-in, losing the phone loses the key, which defeats the main reason (restore after loss), and it rules out server-side features later. Worth reopening if parents ask for it. It would need a recovery phrase.

### E. Server Actions for uploads

Rejected for the reasons in section 5 (action IDs, one at a time, 1 MB).

### F. Move the log to IndexedDB now

Not needed: a heavy year of logging is about 1–2 MB, well under the `localStorage` limit. It would also remove the existing two-tab overwrite problem, but that is a separate change.

## Consequences

- **Nothing in the parser or the recipes has to change.** Because the server never merges, the problems a merge would cause (the 12-type cap, custom entries whose type has not arrived, two open timers) do not arise. A restore reads the snapshot through `parseLog`, which repairs invalid data, and copies only the baby profile, event types and entries onto the phone's current state, so the phone keeps its own language and sky theme (see section 3).
- **Two tabs of one phone.** Today each tab keeps its own copy of the log and a commit in one tab can overwrite the other's saved changes (an existing bug). Backup mirrors whatever the phone holds, so such an overwrite would reach the backup too. To keep this from happening in the ordinary case, `store.tsx` must reload its copy on a `storage` event for `naptap.daybook.v1`, so a tab's next commit starts from the other tab's saved state. That narrows the window to the moment between a write and its event, but `localStorage` has no compare-and-set, so it cannot close it. Uploads read `localStorage` under a Web Lock, so two tabs never upload at once. If lost writes between tabs turn out to matter, the fix is a single active tab (a Web Lock held by the writing tab) or IndexedDB, and either belongs in its own decision. This ADR does not claim to fix it.
- **Uploads grow with history**, not with each change: a whole snapshot on every change (once a minute at most until 1 November 2026, when uploads became immediate; a heavy day is a few dozen uploads). Compression helps. If this becomes a problem, that is the signal to build the per-record sync.
- **Product docs.** `PRODUCT.md` ("no account and no cloud copy") and `docs/prd/daybook-as-built.md` (accounts, backup out of scope) must change in the PR that ships sign-in. `PRODUCT.md` won over this ADR until then; step 5 made that change.
- **A name clash.** **Account** already names the Conta screen in `GLOSSARY.md`. Proposed user-facing terms, to add when the feature exists: **Cópia na nuvem / Cloud copy**, **Entrar / Sign in**. The glossary also bans "database" and "sync" in user-facing text. **Save** keeps its meaning (written on this phone).
- **Operations.** The server must never log request bodies (health data). Data export (GDPR Article 20, and the first server-side feature) can be built directly from the snapshot. Hosting needs a database, an email sender for magic links, and EU data residency.
- **Testing.** The hash and waiting logic and the choice cases are pure functions, tested with vitest like `commit.ts`, one test per row of the table in section 6, plus these: **Not linked.** A signed-in phone that has not answered the confirm uploads nothing on a commit, a foreground or a timer; after **Start empty**, only the new log is uploaded. **Lost response.** An upload lands, its response is lost, the parent logs a dose, and the next upload starts; expected: the phone reads the backup first, sees its own hash, adopts the version, sends the dose, and shows no choice screen. If the server has moved on to another hash and version, expected: the choice screen. **Restore keeps the device.** An English phone with the night sky restores a backup; expected: it is still English with the night sky. **Language change.** Changing the language does not make the log waiting. The data access layer is tested against a real database in CI: a `postgres` job runs the store and inbox suites on a `postgres:17` service container (`npm run test:postgres`), plus concurrency tests that pg-mem cannot run (parallel sign-in claims, two uploads from the same base with exactly one winner, a post or an ack against the cleanup, double acks, two migrate runs, account deletion leaving no row in any table). The same suites also run, faster, on the JSON file, an in-memory store and pg-mem; **pg-mem is only the fast local layer**: its adapter does not isolate `BEGIN`, does not roll back on `ROLLBACK` and ignores `FOR UPDATE`, so it says nothing about races, rollbacks or locks. In CI neither layer may skip: a pg-mem that cannot load, or a missing real server in that job, fails the run. The e2e smoke tests must keep passing unchanged, as proof that a parent who never signs in sees no change. A new e2e test covers sign in, log, then restore in a fresh browser context.
- **Rollout, one stacked PR per step:** (1) the server, magic-link sign-in and `PUT`/`GET /api/backup`, behind a flag; (2) the upload loop, the Conta status, and `store.tsx` following `storage` events; (3) restore and the choice screens; (4) account deletion; (5) the product docs and glossary.

## Deferred: per-record sync

If NapTap later needs several devices or two parents, a per-record sync would build on the snapshot backup. It needs its own ADR, written after this one has shipped. Review of the earlier draft found these hazards, which that ADR must answer:

- **Revision gaps.** Two rounds that read the same revision and both write the next one let a phone's cursor skip a record. Rounds for one daybook must be serialized (`SELECT ... FOR UPDATE` on Postgres, `BEGIN IMMEDIATE` on SQLite, since a plain `BEGIN` only locks at the first write).
- **Edits in flight.** A pull must never overwrite a record the parent changed while the request was out, and a late response must be dropped.
- **Echoes.** Applying a pull must not queue the pulled records for upload.
- **Retries.** A replayed upload must not overwrite a newer write from another device, which needs a per-device counter that survives sign-out.
- **Cross-account leaks.** Signing in to another account must never upload the previous account's log without a confirm.
- **Several tabs.** `localStorage` has no compare-and-set, so a read, merge and write of the whole log can overlap another tab's write. Re-reading narrows that window but cannot close it. Use a single active writer (Web Locks) or IndexedDB.
- **Parser rules that break under merging.** `parseEventTypes` stops at 12 types, `parseCustom` drops entries whose type has not arrived, and "at most one open sleep or breast" is enforced only when a parent taps.
- **Records with no id.** The baby profile has none. Syncing it as one body lets a name edit upload a stale birth date. Sync it per field.

## Open questions

- **Hosting and database vendor.** **Decided, 26 October 2026:** Vercel with Neon Postgres (`DATABASE_URL`). EU region is a requirement on the Neon project, not something the Vercel integration sets by itself. Supabase and a VPS with SQLite were not chosen.
- **Auth library.** **As built:** the in-house email-code (originally magic-link) and session layer over `ServerStore` (`src/server/`). AuthKit and Supabase Auth were not adopted.
- **Email sender.** **Decided, 26 October 2026:** Resend (`RESEND_API_KEY`, `NAPTAP_EMAIL_FROM`). The console mailer remains for local development.
- **Consent text, privacy notice and data retention.** **Written, 30 October 2026 (issue #79); legal review not done, and no longer a condition (6 November 2026).** The text, the opt-in and the retention it states are built (see "Consent", below). They were written from what the code does, not by a lawyer, and nobody has reviewed them since.

## Closing note (6 November 2026)

The five steps of the rollout shipped, and the choices in "Open questions" are made. This ADR is closed: what is left is operation (docs/operations/cloud-backup.md) or a new decision.

**The legal review is no longer a condition for turning the flags on.** The maintainer removed it. It was not done: no lawyer has read the privacy note or the consent text, and nothing here claims otherwise. The privacy note itself says nothing about a review. What this ADR records is a decision to launch without one, not an answer to the questions it was meant to settle. They stay known and open, for whoever picks them up:

- whether the note must give a postal address;
- whether the parent's declaration of parental responsibility is enough for the child's data;
- whether a data protection impact assessment is required;
- whether Vercel's Hobby plan fits a service for other people's health data.

**Also not built, and not a condition either:** a data export (Article 20 is met by hand, on request); making the server refuse uploads from an account that agreed to an older `CONSENT_VERSION`; a keyed hash (HMAC) for the sign-in cooldown and network rows; and the shortest Neon history window and Resend log retention the plans allow, which is a go-live step in the operations doc.

**Turning the flags on is not part of this change.** It is an operator step (build-time `NEXT_PUBLIC_CLOUD_BACKUP=1`), done after the operations checklist. Per-record sync stays deferred to its own ADR, as above.
