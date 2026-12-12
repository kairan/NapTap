import assert from "node:assert/strict";
import { test } from "vitest";
import type { OutcomeCount } from "@/server/store";
import { composeReport, dayOf, isFailure } from "./outcomes.ts";

// 2026-11-03 is a Tuesday, 2026-11-09 a Monday; the cron runs at 04:17 UTC.
const TUESDAY = Date.parse("2026-11-03T04:17:00Z");
const MONDAY = Date.parse("2026-11-09T04:17:00Z");

const row = (day: string, name: string, outcome: string, count = 1): OutcomeCount => ({ day, name, outcome, count });

test("a day is the UTC day, whatever the local clock", () => {
  assert.equal(dayOf(Date.parse("2026-11-03T23:59:59.999Z")), "2026-11-03");
  assert.equal(dayOf(Date.parse("2026-11-04T00:00:00Z")), "2026-11-04");
});

test("a failure is a thrown error, a 5xx, or a sign-in that could not send or sign in", () => {
  for (const [name, outcome] of [
    ["backup.put", "error"],
    ["backup.put", "500"],
    ["inbox.get", "503"],
    ["signin.request", "send-failed"],
    ["signin.request", "no-public-url"],
    ["signin.request", "cap-reached"],
    ["signin.verify", "code-locked"],
    ["signin.verify", "db-error"],
    ["signin.verify", "session-error"],
    ["cron.cleanup", "error"],
  ]) {
    assert.ok(isFailure(name, outcome), `${name} ${outcome}`);
  }
  for (const [name, outcome] of [
    ["backup.put", "409"],
    ["backup.get", "404"],
    ["session.get", "401"],
    ["signin.request", "sent"],
    ["signin.request", "ip-limit"],
    ["signin.request", "cooldown"],
    ["signin.request", "locked"],
    ["signin.verify", "code-failed"],
    ["signin.verify", "ip-limit"],
    ["backup.put", "cap-reached"],
  ]) {
    assert.ok(!isFailure(name, outcome), `${name} ${outcome}`);
  }
});

test("a quiet weekday sends nothing, even with failures on other days", () => {
  const rows = [row("2026-11-01", "backup.put", "500"), row("2026-11-02", "signin.request", "sent", 4)];
  assert.ok(composeReport(TUESDAY, rows) === null);
  assert.ok(composeReport(TUESDAY, []) === null);
});

test("yesterday's failures are reported on any day, summed in the subject", () => {
  const report = composeReport(TUESDAY, [
    row("2026-11-02", "backup.put", "409", 3),
    row("2026-11-02", "backup.put", "500", 2),
    row("2026-11-02", "signin.request", "send-failed"),
    row("2026-11-03", "backup.put", "500"),
  ]);
  assert.ok(report);
  assert.equal(report.subject, "NapTap: 3 failures on 2026-11-02");
  assert.match(report.text, /^Failures on 2026-11-02 \(UTC\):\n {2}backup\.put 500: 2\n {2}signin\.request send-failed: 1\n/);
  assert.doesNotMatch(report.text, /409/);
  assert.doesNotMatch(report.text, /every Monday/);
});

test("Monday sends the week's totals even when nothing failed, so a missing Monday email means the check stopped", () => {
  const report = composeReport(MONDAY, [
    row("2026-11-01", "backup.put", "500"),
    row("2026-11-02", "signin.request", "sent", 2),
    row("2026-11-05", "signin.request", "sent", 3),
    row("2026-11-08", "backup.put", "409"),
    row("2026-11-09", "signin.request", "sent", 9),
  ]);
  assert.ok(report);
  assert.equal(report.subject, "NapTap: weekly summary to 2026-11-08, no failures yesterday");
  assert.match(
    report.text,
    /^Everything counted from 2026-11-02 to 2026-11-08 \(UTC\):\n {2}backup\.put 409: 1\n {2}signin\.request sent: 5\n/,
  );
  assert.match(report.text, /every Monday/);
  assert.equal(composeReport(MONDAY, [])?.text.includes("  nothing"), true);
});

test("a Monday with failures yesterday leads with them, then the week", () => {
  const report = composeReport(MONDAY, [row("2026-11-08", "signin.verify", "db-error")]);
  assert.ok(report);
  assert.equal(report.subject, "NapTap: 1 failure on 2026-11-08");
  assert.ok(report.text.indexOf("Failures on") < report.text.indexOf("Everything counted"));
});
