import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { DAY_MS, HOUR_MS } from "@/inbox/limits";
import { LINK_REQUEST_KEPT_MS, UNCONFIRMED_ACCOUNT_KEPT_MS } from "@/backup/server/store";
import { privacyNoteText } from "@/backup/privacy-note";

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
  const comment = read("src/backup/server/store.ts").match(/\/\*\*\n \* How old an account that was never confirmed[\s\S]*?\*\//);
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
