---
status: accepted
date: 2026-12-04
---

# Reminders: set per type on the phone, sent by the server as Web Push

**Decision.** A parent can set **reminders** for each type: the five built-in activities (sleep, amamentação, medicine, diaper, health) and their own event types. A type can have one reminder **after the last one** (a duration counted from the end of its newest entry; from its time, for an instant) and up to four **daily times** (`HH:MM` on this phone's clock). The settings live in the log under `reminders`, on this phone only, like the language and the sky: the cloud copy does not carry them, and **Start empty** and a restore keep them (less those of a custom type that is gone).

The phone works out what is due and the server only sends it. After every change to the log or the settings, and when the app opens, the phone expands the reminders into a list of **upcoming notifications**: an instant, a title and a body, for the next seven days. It sends that list, with its Web Push subscription, to `PUT /api/reminders`. The server keeps the list and nothing else of the log. A **Vercel Schedule** calls `GET /api/cron/reminders` every 15 minutes, and the route sends each notification whose time has come as a Web Push (VAPID, the `web-push` package). The service worker (`public/sw.js`) shows it, and a tap opens NapTap.

The layer is off unless the build sets `NEXT_PUBLIC_REMINDERS=1`, like the cloud copy and the assistant inbox, and with it off every route is a 404 and no service worker is registered.

## Context

The parent asked for notifications for any event type, of both kinds (after the last one, at set times), for anyone, with no sign-in.

A web page cannot schedule a notification for later on its own. The Notification Triggers API was abandoned, and a timer in the page or the service worker stops when the browser freezes or closes it, which on a phone is within minutes. A notification that has to arrive while the app is closed has to be pushed by a server at that time.

The server cannot work out what is due itself: the log is on the phone (and on the server only for a parent who signed in to the cloud copy, as one opaque snapshot it never reads). The phone already has the rules and the time helpers that handle a 23 or 25 hour day, so it decides, and the server stays a clock and a sender, as it stays a store for the cloud copy (ADR 0001).

The project is on Vercel's Hobby plan. Cron Jobs there run at most once a day, and Vercel Schedules always run within a 15 minute window of their time and at most every 15 minutes. The parent chose to accept that over an outside minute ping or a paid plan.

## How it works

- **No account.** The phone makes a random secret once (`naptap.reminders.device.v1` in `localStorage`, beside the log, not in it) and sends it as `Authorization: Bearer`. The server keys the device by the SHA-256 of the secret, as it keys sessions, so a database read does not give anyone the means to replace a device's list. A `DELETE` (turning reminders off) removes the device and its list.
- **The list replaces the last one.** A `PUT` holds the whole list, so a reminder the parent removed, or an "after the last one" that moved because they logged the next one, simply is not in it. A notification is keyed by its tag and instant; one that was already sent and is in the new list again stays sent, so a list sent again a minute after the send does not send it twice.
- **The phone sends the recent past too.** The list holds notifications from an hour ago onward (`GRACE_MS`), the same hour the sender still sends one late (`LATE_MS`), because the sender runs up to 15 minutes late and a run can be missed. Without them, a list sent at 20:03 would drop the 20:00 medicine reminder before the 20:10 run sent it. One the parent made pointless by logging (the next feed at 20:02) has moved and is not in the list.
- **The sender.** Each run first removes what has expired (below), then claims the due notifications that are not sent and not more than an hour late, 25 at a time, marks them sent, and pushes the batch in parallel with a 5 second timeout. It stops claiming after 40 seconds, well inside the function's 60: a claim marks its rows sent, so a run claims only what it can push before it is stopped, and what is left waits for the next run. A push service that answers 404 or 410 means the subscription is gone (the parent turned notifications off in the system, or uninstalled): the device is removed, unless it has sent a new subscription since, and its other reminders in the run are skipped. Any other failure is counted for the daily report and the notification is not tried again: a reminder an hour late is worse than none.
- **Turning off wins.** Only turning on subscribes. An upload takes the phone's lock (`naptap.reminders`) and reads the device secret and the subscription under it, so an upload that waited out a turn-off finds neither and sends nothing, instead of bringing the device back.
- **What the server holds** for a device: the hash of its secret, the push subscription (an endpoint URL at the browser's push service and its keys), the list (instant, title, body, tag, sent) and when the device last sent one. Instants are absolute, so it needs no time zone. The titles and bodies are what the phone shows: the type's name and the reminder ("Medicamento · 3h desde o último"), never the baby's name or a note.
- **Retention.** The sender's run removes a notification a day after its time, and a device that has not sent a list for 30 days. Two runs can be 30 minutes apart (each within its 15 minute window), so a notification lives at most a day and 30 minutes after its time, and a device at most 30 days and 30 minutes after its phone last opened NapTap. The removal runs first, before the keys are checked, so a run that cannot send still removes. It is in the sender and not in the daily cleanup cron because that cron belongs to the cloud copy and is a 404 while its flag is off; with the reminders flag off, the sender is a 404 too and nothing is removed until it is on again. A phone that opens NapTap daily keeps its device.

## Constraints

- **Up to 15 minutes late on Hobby**, and up to 30 if one run comes at the start of its window and the next at the end. The settings screen says reminders can arrive a few minutes late. On a Pro plan the schedule can run every minute with a one minute window, with no code change but `vercel.json`.
- **Seven days ahead.** A phone that does not open NapTap for a week stops getting its daily reminders after the seventh day. The sender removes it after 30 days.
- **iPhone only from the home screen.** Safari delivers Web Push only to a site added to the home screen (iOS 16.4 and later). The settings screen says so when NapTap runs in a Safari tab.
- **The server sends only to known push services.** The endpoint is a URL the client gives, and the server posts to it, so a URL to anywhere else is refused (400): it would let anyone make our server call an address of their choosing. The list is the push services of Chrome and Android (FCM), Firefox (Mozilla), Safari (Apple) and Edge (Windows).
- **Limits.** A list holds at most 250 notifications, a title 80 characters and a body 200. The server holds at most 2,000 devices; past that a new device is refused (503) and an existing one can still update.

## Consequences

- **A second phone has its own reminders.** They are device settings, and each phone sends its own list from its own log. Two parents with two phones do not see each other's entries (NapTap has no sharing), so a reminder on one phone does not know the other phone logged the feed. That is the cost of keeping the log on the phone, and it is the same for every other view.
- **A new layer on the server with no account.** The outcome counts and the store cover it like the others (a count is kept when either flag is on; the daily report itself still runs with the cloud copy's cron). It shares the store and its Postgres database, so production with reminders on needs `DATABASE_URL`, as it does for the cloud copy.
- **New secrets.** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a `mailto:` or `https:` address the push services can reach the operator at). In production, a missing one answers 503 and the sender sends nothing, and the settings screen says reminders are unavailable. The sender also needs `CRON_SECRET`, as the cleanup does: without it in production the sender answers 503, which the daily report counts as a failure, rather than a 401, which it does not. `docs/operations/reminders.md` has the setup.
- **A service worker.** `public/sw.js` handles `push` and `notificationclick` and nothing else: it caches nothing and does not intercept requests, so the app loads exactly as before.
