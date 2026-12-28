import assert from "node:assert/strict";
import { test } from "vitest";
import {
  ageParts,
  dateLine,
  formatAgo,
  formatShortAgo,
  formatClock,
  formatClockAtMinute,
  formatColumnDuration,
  formatDuration,
  formatExactDuration,
  formatLiveDuration,
  fromDurationInput,
  toDurationInput,
  weekOfLife,
} from "./time.ts";

test("formatExactDuration keeps the seconds an hour or more in", () => {
  assert.equal(formatExactDuration(3_620_000, "pt"), "1h 0min 20 s");
  assert.equal(formatExactDuration(3_665_000, "en"), "1h 1min 5 sec");
  assert.equal(formatExactDuration(3_600_000, "pt"), "1h");
  assert.equal(formatExactDuration(3_900_000, "pt"), "1h 5min");
  assert.equal(formatExactDuration(125_000, "pt"), "2min 5 s");
  assert.equal(formatExactDuration(0, "pt"), "0 s");
});

const birthDate = "2026-04-22";
const today = new Date(2026, 8, 28, 12, 0);

test("ageParts returns 5 months and 6 days for the spec example", () => {
  assert.deepEqual(ageParts(birthDate, today), { months: 5, days: 6 });
});

test("weekOfLife returns 23 for the spec example", () => {
  assert.equal(weekOfLife(birthDate, today), 23);
});

test("formatShortAgo joins hours and minutes, and turns to days after 24h", () => {
  const ago = (minutes: number) => formatShortAgo(minutes * 60_000, "pt");
  assert.deepEqual([0.5, 1, 59, 60, 65, 1439, 1440, 1500].map(ago), [
    "há <1min", "há 1min", "há 59min", "há 1h", "há 1h05", "há 23h59", "há 1d", "há 1d 1h",
  ]);
  assert.equal(formatShortAgo(65 * 60_000, "en"), "1h05 ago");
});

test("formatAgo says how far ahead a moment later than the clock is, never just now", () => {
  assert.equal(formatAgo(-(3 * 60 + 21) * 60_000, "pt"), "daqui a 3h 21min");
  assert.equal(formatAgo(-(3 * 60 + 21) * 60_000, "en"), "in 3h 21min");
  assert.equal(formatAgo(-5 * 60_000, "pt"), "daqui a 5min");
  assert.equal(formatAgo(-30_000, "pt"), "há <1min");
  assert.equal(formatAgo(-(2 * 24 + 4) * 3_600_000, "en"), "in 2d 4h");
});

test("formatAgo shows under one minute in Portuguese and English", () => {
  assert.equal(formatAgo(30_000, "pt"), "há <1min");
  assert.equal(formatAgo(30_000, "en"), "<1min ago");
});

test("formatAgo shows minutes only under one hour", () => {
  assert.equal(formatAgo(15 * 60_000, "pt"), "há 15min");
  assert.equal(formatAgo(15 * 60_000, "en"), "15min ago");
});

test("formatAgo shows hours and minutes under one day", () => {
  assert.equal(formatAgo((2 * 60 + 25) * 60_000, "pt"), "há 2h 25min");
  assert.equal(formatAgo((2 * 60 + 25) * 60_000, "en"), "2h 25min ago");
});

test("formatAgo drops a zero minute part under one day", () => {
  assert.equal(formatAgo(3 * 60 * 60_000, "pt"), "há 3h");
  assert.equal(formatAgo(3 * 60 * 60_000, "en"), "3h ago");
});

test("formatAgo shows days and hours from twenty-four hours", () => {
  assert.equal(formatAgo((4 * 24 + 5) * 60 * 60_000, "pt"), "há 4d 5h");
  assert.equal(formatAgo((4 * 24 + 5) * 60 * 60_000, "en"), "4d 5h ago");
});

test("formatAgo drops a zero hour part from twenty-four hours", () => {
  assert.equal(formatAgo(2 * 24 * 60 * 60_000, "pt"), "há 2d");
  assert.equal(formatAgo(2 * 24 * 60 * 60_000, "en"), "2d ago");
});

test("formatDuration shows hours and minutes", () => {
  assert.equal(formatDuration(79 * 60_000, "pt"), "1h 19min");
  assert.equal(formatDuration(79 * 60_000, "en"), "1h 19min");
});

test("formatDuration shows minutes and seconds", () => {
  assert.equal(formatDuration((7 * 60 + 10) * 1000, "pt"), "7min 10 s");
  assert.equal(formatDuration((7 * 60 + 10) * 1000, "en"), "7min 10 sec");
});

test("formatDuration shows seconds only", () => {
  assert.equal(formatDuration(44_000, "pt"), "44 s");
  assert.equal(formatDuration(44_000, "en"), "44 sec");
});

test("duration input round-trips hours minutes and seconds", () => {
  assert.equal(toDurationInput(2 * 60_000 + 7_000), "00:02:07");
  assert.equal(fromDurationInput("00:02:07"), 2 * 60_000 + 7_000);
  assert.equal(fromDurationInput("00:02"), 2 * 60_000);
  assert.ok(fromDurationInput("nope") === null);
});

test("formatClock uses twenty-four hour HH:MM", () => {
  assert.equal(formatClock(new Date(2026, 8, 28, 14, 41)), "14:41");
  assert.equal(formatClock(new Date(2026, 8, 28, 9, 5)), "09:05");
});

test("formatClockAtMinute maps day minutes to twenty-four hour HH:MM", () => {
  assert.equal(formatClockAtMinute(14 * 60 + 30), "14:30");
  assert.equal(formatClockAtMinute(9 * 60 + 5), "09:05");
  assert.equal(formatClockAtMinute(14 * 60 + 30.4), "14:30");
});

test("dateLine formats today in Portuguese and English", () => {
  const monday = new Date(2026, 8, 28, 10, 0);
  assert.equal(dateLine(monday, monday, "pt"), "Hoje, segunda, 28 set.");
  assert.equal(dateLine(monday, monday, "en"), "Today, Monday, 28 Sep.");
});

test("formatLiveDuration shows whole minutes and never seconds", () => {
  assert.equal(formatLiveDuration(0), "<1min");
  assert.equal(formatLiveDuration(59_999), "<1min");
  assert.equal(formatLiveDuration(60_000), "1min");
  assert.equal(formatLiveDuration(9 * 60_000 + 5_000), "9min");
  assert.equal(formatLiveDuration(59 * 60_000 + 59_000), "59min");
  assert.equal(formatLiveDuration(60 * 60_000 + 7_000), "1h");
  assert.equal(formatLiveDuration((72 * 60 + 7) * 1000), "1h 12min");
  assert.equal(formatLiveDuration((6 * 60 + 17) * 60_000 + 42_000), "6h 17min");
  assert.equal(formatLiveDuration(-5_000), "<1min");
});

test("formatColumnDuration keeps a day's total to about four characters", () => {
  const min = 60_000;
  assert.equal(formatColumnDuration(0), "0m");
  assert.equal(formatColumnDuration(45 * min), "45m");
  assert.equal(formatColumnDuration(8 * 60 * min), "8h");
  assert.equal(formatColumnDuration((7 * 60 + 1) * min), "7h01");
  assert.equal(formatColumnDuration((7 * 60 + 31) * min + 59_000), "7h31");
  assert.equal(formatColumnDuration(-5), "0m");
});

test("ageParts never goes negative when the birth day is past the end of a month", () => {
  assert.deepEqual(ageParts("2026-01-31", new Date(2026, 2, 1, 12)), { months: 1, days: 1 });
  assert.deepEqual(ageParts("2026-01-31", new Date(2026, 1, 28, 12)), { months: 1, days: 0 });
  assert.deepEqual(ageParts("2026-01-31", new Date(2026, 2, 31, 12)), { months: 2, days: 0 });
  assert.deepEqual(ageParts("2026-01-30", new Date(2026, 2, 1, 12)), { months: 1, days: 1 });
  assert.deepEqual(ageParts("2026-01-29", new Date(2026, 2, 1, 12)), { months: 1, days: 1 });
  assert.deepEqual(ageParts("2026-03-31", new Date(2026, 4, 1, 12)), { months: 1, days: 1 });
  assert.deepEqual(ageParts("2026-08-31", new Date(2026, 9, 1, 12)), { months: 1, days: 1 });
});

test("ageParts counts a leap February", () => {
  assert.deepEqual(ageParts("2028-01-31", new Date(2028, 1, 29, 12)), { months: 1, days: 0 });
  assert.deepEqual(ageParts("2028-01-31", new Date(2028, 2, 1, 12)), { months: 1, days: 1 });
  assert.deepEqual(ageParts("2028-01-30", new Date(2028, 1, 29, 12)), { months: 1, days: 0 });
  assert.deepEqual(ageParts("2028-01-29", new Date(2028, 1, 29, 12)), { months: 1, days: 0 });
  assert.deepEqual(ageParts("2028-02-29", new Date(2029, 1, 28, 12)), { months: 12, days: 0 });
  assert.deepEqual(ageParts("2028-02-29", new Date(2029, 2, 1, 12)), { months: 12, days: 1 });
});

test("ageParts days are never negative for any birth day and any date", () => {
  for (const birth of ["2026-01-29", "2026-01-30", "2026-01-31", "2028-01-31", "2026-05-31"]) {
    for (let offset = 0; offset < 400; offset += 1) {
      const day = new Date(2026, 4, 31 + offset, 12);
      const parts = ageParts(birth, day);
      if (parts === null) continue;
      assert.ok(parts.days >= 0 && parts.days <= 31, `${birth} on ${day.toDateString()}`);
      assert.ok(parts.months >= 0);
    }
  }
});
