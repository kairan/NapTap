# Reminders: setup

The server half of [ADR 0012](../adr/0012-reminders-by-web-push.md): `PUT`/`DELETE /api/reminders` keeps each phone's list of upcoming notifications, and `GET /api/cron/reminders` sends what is due as Web Push. Nothing changes for a parent unless `NEXT_PUBLIC_REMINDERS=1` is set at **build** time. Reminders need no account, so they do not need the cloud copy's flag.

## Local development

- `NEXT_PUBLIC_REMINDERS=1` turns on the service worker, the reminders state and the routes.
- Make a VAPID key pair once: `pnpm exec web-push generate-vapid-keys`. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`mailto:you@…`) in `.env.local`. Without all three, saving a list and sending answer 503, in development too: a stand-in key would be refused by every push service.
- With no `DATABASE_URL` the store is the JSON file, as for the cloud copy.
- Nothing calls the sender locally. Call it yourself: `curl http://localhost:43123/api/cron/reminders` (add `-H "Authorization: Bearer $CRON_SECRET"` if you set one).
- Web Push needs a secure context: `localhost` works; a phone on the LAN needs HTTPS (the tailnet's address).

## Production (Vercel)

1. **Migrate, then deploy.** `005_reminders.sql` adds `reminder_devices`, `reminder_notifications` and `reminder_device_starts`. Run `pnpm run migrate` against the unpooled URL as in [cloud-backup.md](cloud-backup.md), step 4, before a deploy with the flag on. Production with the flag on needs `DATABASE_URL`, like the cloud copy.
2. **Keys.** Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (build time, it ships in the page), `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` on Production. Keep the pair. With a new pair, every phone's subscription stops working: the phone shows reminders off (a subscription made with another key counts as none), and turning them on again replaces it. Until then the sender still pushes each device's stored list with the new key, the push services refuse it, and each refusal counts as `push-failed` in the daily report, for up to the seven days the lists reach; those devices go after 30 days.
3. **`CRON_SECRET`.** The same secret as the cleanup. Vercel sends it to the schedule's path. Without it, production answers 503 to every run, and nothing is sent; the daily report counts the 503 (when the cloud copy, whose cron sends the report, is on).
4. **The schedule.** `vercel.json` declares `schedules.send-reminders`: `GET /api/cron/reminders` every 15 minutes. On Hobby it runs within a 15 minute window of its time, so a reminder can be up to 15 minutes late (30 when two runs fall at opposite ends of their windows). New schedules start active in Production and inactive in Preview: to try a Preview, enable it with `vercel schedules enable send-reminders --git-branch <branch> --for 2h`. Check runs with `vercel schedules executions list send-reminders`.
5. **Turn it on.** Set `NEXT_PUBLIC_REMINDERS=1` as a build-time variable and redeploy.

## Retention

The sender's run removes a notification a day after its time, a device that has not sent a list for 30 days, and a device start (the hash of the network that started a device, for the limit of 10 a day) a day old, first, before it checks the keys. A notification lives at most a day and 30 minutes after its time, a device at most 30 days and 30 minutes after its phone last opened NapTap, and a device start a day and 30 minutes (`src/guards/retention.test.ts`). The run also drops outcome counts past 35 days, so they go with the cloud copy off too. With the flag off the sender is a 404, and nothing is removed until it is on again.
