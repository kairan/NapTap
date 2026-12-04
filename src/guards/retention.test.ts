import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { DAY_MS, HOUR_MS } from "@/inbox/limits";
import { LINK_REQUEST_KEPT_MS, UNCONFIRMED_ACCOUNT_KEPT_MS } from "@/server/store";
import { privacyNoteText } from "@/backup/privacy-note";
import { DEVICE_KEPT_MS, DEVICE_STARTS_KEPT_MS, NOTIFICATION_KEPT_MS } from "@/reminders/limits";

// A retention figure is the longest the data can live: the kept time plus the interval of the job
// that removes it (AGENTS.md). Review caught "up to two days" on an account kept one hour by a
// daily cron (#115). The figure is stated in the ADR and the comment; this pins what it is built
// from, so changing the hour or the schedule fails here until the prose is read again.
function read(path: string): string {
  return readFileSync(join(process.cwd(), path), "utf8");
}

test("the cleanup cron runs once a day", () => {
  const { crons } = JSON.parse(read("vercel.json")) as { crons: { path: string; schedule: string }[] };
  const cleanup = crons.filter((cron) => cron.path === "/api/cron/cleanup");
  assert.equal(cleanup.length, 1);
  assert.match(cleanup[0].schedule, /^\d+ \d+ \* \* \*$/);
});

test("an unconfirmed account lives at most a day and an hour, and the prose says so", () => {
  assert.equal(UNCONFIRMED_ACCOUNT_KEPT_MS + DAY_MS, 25 * HOUR_MS);
  assert.match(read("docs/adr/0001-optional-cloud-backup.md"), /kept for about a day and an hour/);
  assert.match(read("docs/operations/cloud-backup.md"), /about a day and an hour counting the daily run/);
  const comment = read("src/server/store.ts").match(/\/\*\*\n \* How old an account that was never confirmed[\s\S]*?\*\//);
  assert.ok(comment, "the comment on UNCONFIRMED_ACCOUNT_KEPT_MS was not found");
  assert.match(comment[0], /an hour plus a day/);
  assert.doesNotMatch(comment[0], /two days/);
});

test("the sign-in cooldown's hash of the address lives at most a day and an hour, and the note says so", () => {
  assert.equal(LINK_REQUEST_KEPT_MS + DAY_MS, 25 * HOUR_MS);
  assert.match(privacyNoteText().join("\n"), /resumo \(hash\) do email[^.]*\. A limpeza diária apaga-o depois de uma hora, por isso pode ficar até um dia e uma hora/);
  // The hour the note names is the constant's, not a figure that can drift from it.
  assert.equal(LINK_REQUEST_KEPT_MS, HOUR_MS);
});

test("a reminder device lives at most 30 days and 30 minutes, a notification and a device start a day and 30 minutes, and the prose says so", () => {
  const { schedules } = JSON.parse(read("vercel.json")) as { schedules: Record<string, { path: string; schedule: string }> };
  const sender = Object.values(schedules).filter((schedule) => schedule.path === "/api/cron/reminders");
  assert.equal(sender.length, 1);
  // Every 15 minutes, and on Hobby within a 15 minute window: two runs at most 30 minutes apart.
  assert.equal(sender[0].schedule, "*/15 * * * *");
  const gap = 30 * 60_000;
  assert.equal(DEVICE_KEPT_MS + gap, 30 * DAY_MS + gap);
  assert.equal(NOTIFICATION_KEPT_MS + gap, DAY_MS + gap);
  assert.equal(DEVICE_STARTS_KEPT_MS + gap, DAY_MS + gap);
  const adr = read("docs/adr/0012-reminders-by-web-push.md");
  assert.match(adr, /a notification lives at most a day and 30 minutes after its time, and a device at most 30 days and 30 minutes/);
  assert.match(adr, /the hash of a network that started a device at most a day and 30 minutes/);
  assert.match(read("docs/operations/reminders.md"), /a device at most 30 days and 30 minutes/);
  assert.match(read("docs/operations/reminders.md"), /a device start a day and 30 minutes/);
  assert.match(read("src/reminders/limits.ts"), /a device lives\n \* at most this plus 30 minutes/);
  assert.match(read("src/reminders/limits.ts"), /it lives at most\n \* a day and 30 minutes/);
});
