import assert from "node:assert/strict";
import { test } from "vitest";
import {
  dayEndMs,
  dayJournal,
  minuteOfDay,
  nightBounds,
  nightSleepForDay,
  type DayJournal,
} from "./journal-layout.ts";
import type { LogEntry, SleepKind } from "./types.ts";

function d(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  return new Date(year, monthIndex, day, hour, minute, second);
}

// Where the gaps sit on the track; their instants have tests of their own.
function gapMinutes(gaps: DayJournal["awakeGaps"]) {
  return gaps.map(({ startMinute, endMinute, toNow }) => ({ startMinute, endMinute, toNow }));
}

function sleep(
  id: string,
  start: Date,
  end: Date | null,
  sleepKind?: SleepKind,
  pausedMs?: number,
): LogEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    ...(sleepKind ? { sleepKind } : {}),
    ...(pausedMs ? { pausedMs } : {}),
    note: "",
  };
}

test("sleep labels follow original start hour (soneca 07–18:59, noite otherwise)", () => {
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 29);
  const cases: { start: Date; label: "soneca" | "noite" }[] = [
    { start: d(2026, 8, 28, 14, 0), label: "soneca" },
    { start: d(2026, 8, 28, 20, 0), label: "noite" },
    { start: d(2026, 8, 28, 7, 0), label: "soneca" },
    { start: d(2026, 8, 28, 18, 59), label: "soneca" },
    { start: d(2026, 8, 28, 6, 59), label: "noite" },
    { start: d(2026, 8, 28, 19, 0), label: "noite" },
    { start: d(2026, 8, 28, 18, 30), label: "soneca" },
  ];
  for (const { start, label } of cases) {
    const end = new Date(start.getTime() + 30 * 60_000);
    const journal = dayJournal([sleep(`s-${start.getHours()}`, start, end)], day, now);
    assert.equal(journal.sleepBlocks.length, 1);
    assert.equal(journal.sleepBlocks[0].label, label);
  }
  const evening = dayJournal(
    [sleep("s-evening", d(2026, 8, 28, 18, 30), d(2026, 8, 28, 20, 0))],
    day,
    now,
  );
  assert.equal(evening.sleepBlocks[0].label, "soneca");
});

test("past day shows one awake gap between sleeps, not before or after", () => {
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 29);
  const entries = [
    sleep("s1", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
    sleep("s2", d(2026, 8, 28, 12, 30), d(2026, 8, 28, 13, 30)),
  ];
  const journal = dayJournal(entries, day, now);
  assert.deepEqual(gapMinutes(journal.awakeGaps), [
    { startMinute: 11 * 60, endMinute: 12 * 60 + 30, toNow: false },
  ]);
});

test("20-minute gap between sleeps is omitted", () => {
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 29);
  const entries = [
    sleep("s1", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
    sleep("s2", d(2026, 8, 28, 11, 20), d(2026, 8, 28, 12, 0)),
  ];
  const journal = dayJournal(entries, day, now);
  assert.equal(journal.awakeGaps.length, 0);
});

test("40-minute awake gap is kept, 39-minute gap is omitted", () => {
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 29);
  const kept = dayJournal(
    [
      sleep("a", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
      sleep("b", d(2026, 8, 28, 11, 40), d(2026, 8, 28, 12, 0)),
    ],
    day,
    now,
  );
  assert.deepEqual(gapMinutes(kept.awakeGaps), [
    { startMinute: 11 * 60, endMinute: 11 * 60 + 40, toNow: false },
  ]);

  const omitted = dayJournal(
    [
      sleep("a", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
      sleep("b", d(2026, 8, 28, 11, 39), d(2026, 8, 28, 12, 0)),
    ],
    day,
    now,
  );
  assert.equal(omitted.awakeGaps.length, 0);
});

test("event rows list instants and clipped custom timer on both days; sleep is not a row", () => {
  const timerStart = d(2026, 8, 27, 23, 0);
  const timerEnd = d(2026, 8, 28, 2, 0);
  const typeId = "type-bath";
  const entries: LogEntry[] = [
    sleep("sleep-1", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
    {
      id: "diaper-1",
      kind: "diaper",
      at: d(2026, 8, 28, 9, 15).toISOString(),
      condition: "wet",
      note: "",
    },
    {
      id: "custom-instant",
      kind: "custom",
      mode: "instant",
      typeId: "type-star",
      at: d(2026, 8, 28, 16, 45).toISOString(),
      note: "",
    },
    {
      id: "med-1",
      kind: "medicine",
      at: d(2026, 8, 28, 8, 0).toISOString(),
      name: "Vit",
      amount: 1,
      unit: "drops",
      note: "",
    },
    {
      id: "health-1",
      kind: "health",
      at: d(2026, 8, 28, 12, 0).toISOString(),
      title: "Fever",
      note: "",
    },
    {
      id: "timer-1",
      kind: "custom",
      mode: "timer",
      typeId,
      startedAt: timerStart.toISOString(),
      endedAt: timerEnd.toISOString(),
      note: "",
    },
  ];
  const day28 = d(2026, 8, 28);
  const now = d(2026, 8, 29);
  const journal = dayJournal(entries, day28, now);
  assert.equal(journal.sleepBlocks.length, 1);
  assert.equal(journal.eventRows.find((r) => r.id === "sleep-1"), undefined);

  const diaper = journal.eventRows.find((r) => r.id === "diaper-1");
  assert.ok(diaper);
  assert.equal(diaper.kind, "diaper");
  assert.equal(diaper.minute, 9 * 60 + 15);
  assert.ok(diaper.endMinute === null);

  const medicine = journal.eventRows.find((r) => r.id === "med-1");
  assert.ok(medicine);
  assert.equal(medicine.kind, "medicine");
  assert.equal(medicine.minute, 8 * 60);
  assert.ok(medicine.endMinute === null);

  const health = journal.eventRows.find((r) => r.id === "health-1");
  assert.ok(health);
  assert.equal(health.kind, "health");
  assert.equal(health.minute, 12 * 60);
  assert.ok(health.endMinute === null);

  const instant = journal.eventRows.find((r) => r.id === "custom-instant");
  assert.ok(instant);
  assert.equal(instant.minute, 16 * 60 + 45);
  assert.equal(instant.typeId, "type-star");

  const timer28 = journal.eventRows.find((r) => r.id === "timer-1");
  assert.ok(timer28);
  assert.equal(timer28.minute, 0);
  assert.equal(timer28.endMinute, 2 * 60);
  assert.equal(timer28.typeId, typeId);

  const day27 = d(2026, 8, 27);
  const journal27 = dayJournal(entries, day27, now);
  const timer27 = journal27.eventRows.find((r) => r.id === "timer-1");
  assert.ok(timer27);
  assert.equal(timer27.minute, 23 * 60);
  assert.equal(timer27.endMinute, 24 * 60);
  assert.equal(timer27.typeId, typeId);
});

test("overnight sleep clips per day with noite label on both slices", () => {
  const entries = [
    sleep("night", d(2026, 8, 27, 23, 0), d(2026, 8, 28, 2, 0)),
  ];
  const now = d(2026, 8, 29);
  const startDay = dayJournal(entries, d(2026, 8, 27), now);
  assert.equal(startDay.sleepBlocks.length, 1);
  assert.equal(startDay.sleepBlocks[0].startMinute, 23 * 60);
  assert.equal(startDay.sleepBlocks[0].endMinute, 24 * 60);
  assert.equal(startDay.sleepBlocks[0].label, "noite");
  assert.equal(startDay.sleepBlocks[0].open, false);

  const nextDay = dayJournal(entries, d(2026, 8, 28), now);
  assert.equal(nextDay.sleepBlocks.length, 1);
  assert.equal(nextDay.sleepBlocks[0].startMinute, 0);
  assert.equal(nextDay.sleepBlocks[0].endMinute, 2 * 60);
  assert.equal(nextDay.sleepBlocks[0].label, "noite");
  assert.equal(nextDay.sleepBlocks[0].open, false);
});

test("breast row only on start day; feed totals stay on start day", () => {
  const breastStart = d(2026, 8, 27, 23, 0);
  const breastEnd = d(2026, 8, 28, 2, 0);
  const entries: LogEntry[] = [
    {
      id: "feed-1",
      kind: "breast",
      startedAt: breastStart.toISOString(),
      endedAt: breastEnd.toISOString(),
      runs: [
        {
          side: "left",
          startedAt: breastStart.toISOString(),
          endedAt: breastEnd.toISOString(),
        },
      ],
      note: "",
    },
  ];
  const now = d(2026, 8, 29);
  const day27 = dayJournal(entries, d(2026, 8, 27), now);
  assert.equal(day27.eventRows.length, 1);
  assert.equal(day27.eventRows[0].kind, "breast");
  assert.equal(day27.eventRows[0].minute, 23 * 60);
  assert.equal(day27.eventRows[0].endMinute, 24 * 60);
  assert.equal(day27.totals.feedCount, 1);
  assert.equal(day27.totals.feedMs, 3 * 3_600_000);

  const day28 = dayJournal(entries, d(2026, 8, 28), now);
  assert.equal(day28.eventRows.length, 0);
  assert.equal(day28.totals.feedCount, 0);
  assert.equal(day28.totals.feedMs, 0);
});

test("now marker on today only", () => {
  const now = d(2026, 8, 28, 15, 30);
  const today = dayJournal([], d(2026, 8, 28), now);
  assert.deepEqual(today.now, { minute: 15 * 60 + 30 });

  const yesterday = dayJournal([], d(2026, 8, 27), now);
  assert.ok(yesterday.now === null);
});

test("day totals use clipped sleep and start-day feeds and diapers", () => {
  const overnight = sleep("ov", d(2026, 8, 27, 23, 0), d(2026, 8, 28, 2, 0));
  const day28Entries: LogEntry[] = [
    sleep("s1", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
    sleep("s2", d(2026, 8, 28, 13, 0), d(2026, 8, 28, 13, 30)),
    overnight,
    {
      id: "feed",
      kind: "breast",
      startedAt: d(2026, 8, 28, 15, 0).toISOString(),
      endedAt: d(2026, 8, 28, 15, 10).toISOString(),
      runs: [
        {
          side: "left",
          startedAt: d(2026, 8, 28, 15, 0).toISOString(),
          endedAt: d(2026, 8, 28, 15, 10).toISOString(),
        },
      ],
      note: "",
    },
    {
      id: "d1",
      kind: "diaper",
      at: d(2026, 8, 28, 8, 0).toISOString(),
      condition: "wet",
      note: "",
    },
    {
      id: "d2",
      kind: "diaper",
      at: d(2026, 8, 28, 18, 0).toISOString(),
      condition: "dirty",
      note: "",
    },
  ];
  const now = d(2026, 8, 29);
  const j28 = dayJournal(day28Entries, d(2026, 8, 28), now);
  assert.equal(j28.totals.napCount, 2);
  assert.equal(j28.totals.napMs, 5_400_000);
  // The overnight sleep starts at 23:00, so it is a night sleep though it carries no mark.
  assert.equal(j28.totals.nightSleepCount, 1);
  assert.equal(j28.totals.nightSleepMs, 3 * 3_600_000);
  assert.equal(j28.totals.sleepMs, 5_400_000 + 7_200_000);
  assert.equal(j28.totals.feedCount, 1);
  assert.equal(j28.totals.feedMs, 600_000);
  assert.equal(j28.totals.diaperCount, 2);

  const j27 = dayJournal([overnight], d(2026, 8, 27), now);
  assert.equal(j27.totals.napCount, 0);
  assert.equal(j27.totals.sleepMs, 3_600_000);
});

test("the strip runs to today with at least a week; empty days have zero sleep", () => {
  const entries = [
    sleep("s", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
  ];
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 29);
  const journal = dayJournal(entries, day, now);
  assert.equal(journal.week.length, 7);
  // Yesterday is selected and today is still in the strip, so the parent can step forward.
  assert.equal(journal.week[6].key, "2026-09-29");
  assert.equal(journal.week[0].key, "2026-09-23");
  assert.equal(journal.week[5].key, "2026-09-28");
  assert.equal(journal.week[5].sleepMs, journal.totals.sleepMs);
  assert.equal(journal.week[6].sleepMs, 0);
  assert.equal(journal.totals.sleepMs, 3_600_000);
});

test("the strip reaches back to the first logged day, whatever day is selected", () => {
  const now = d(2026, 8, 29);
  const entries = [sleep("old", d(2026, 8, 10, 10, 0), d(2026, 8, 10, 11, 0))];
  for (const selected of [d(2026, 8, 29), d(2026, 8, 20), d(2026, 8, 10)]) {
    const { week } = dayJournal(entries, selected, now);
    assert.equal(week[0].key, "2026-09-10");
    assert.equal(week[week.length - 1].key, "2026-09-29");
    assert.equal(week.length, 20);
  }
  assert.equal(dayJournal(entries, d(2026, 8, 10), now).week[0].sleepMs, 3_600_000);
});

test("an empty log still shows a week, a selected day older than that extends it, and it is capped", () => {
  const now = d(2026, 8, 29);
  assert.equal(dayJournal([], now, now).week.length, 7);
  assert.equal(dayJournal([], d(2026, 8, 20), now).week[0].key, "2026-09-20");
  const ancient = [sleep("a", d(2020, 0, 1, 10, 0), d(2020, 0, 1, 11, 0))];
  assert.equal(dayJournal(ancient, now, now).week.length, 120);
});

test("today awake gaps: toNow after last sleep, omitted when short, none during open sleep", () => {
  const day = d(2026, 8, 28);
  const afterSleep = dayJournal(
    [sleep("s", d(2026, 8, 28, 6, 0), d(2026, 8, 28, 8, 0))],
    day,
    d(2026, 8, 28, 10, 0),
  );
  assert.deepEqual(gapMinutes(afterSleep.awakeGaps), [
    { startMinute: 8 * 60, endMinute: 10 * 60, toNow: true },
  ]);

  const tooShort = dayJournal(
    [sleep("s", d(2026, 8, 28, 6, 0), d(2026, 8, 28, 8, 0))],
    day,
    d(2026, 8, 28, 8, 20),
  );
  assert.equal(tooShort.awakeGaps.length, 0);

  const openSleep = dayJournal(
    [sleep("open", d(2026, 8, 28, 10, 0), null)],
    day,
    d(2026, 8, 28, 11, 30),
  );
  assert.equal(openSleep.sleepBlocks[0].endMinute, 11 * 60 + 30);
  assert.equal(openSleep.sleepBlocks[0].open, true);
  assert.equal(openSleep.awakeGaps.length, 0);
});

test("a wake before a sleep still in progress stays on today", () => {
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 28, 10, 0);
  const journal = dayJournal(
    [
      sleep("earlier", d(2026, 8, 28, 6, 0), d(2026, 8, 28, 8, 0)),
      sleep("current", d(2026, 8, 28, 9, 0), d(2026, 8, 28, 15, 0)),
    ],
    day,
    now,
  );
  assert.deepEqual(gapMinutes(journal.awakeGaps), [
    { startMinute: 8 * 60, endMinute: 9 * 60, toNow: false },
  ]);
});

test("a wake that ends as the next sleep starts is kept", () => {
  const journal = dayJournal(
    [
      sleep("earlier", d(2026, 8, 28, 6, 0), d(2026, 8, 28, 8, 0)),
      sleep("next", d(2026, 8, 28, 12, 0), d(2026, 8, 28, 13, 0)),
    ],
    d(2026, 8, 28),
    d(2026, 8, 28, 12, 0),
  );
  assert.deepEqual(gapMinutes(journal.awakeGaps), [
    { startMinute: 8 * 60, endMinute: 12 * 60, toNow: false },
  ]);
});

test("an open sleep clips at midnight and stays open only on today", () => {
  const entries = [sleep("open", d(2026, 8, 27, 23, 0), null)];
  const now = d(2026, 8, 28, 2, 0);
  const yesterday = dayJournal(entries, d(2026, 8, 27), now);
  assert.equal(yesterday.sleepBlocks[0].startMinute, 23 * 60);
  assert.equal(yesterday.sleepBlocks[0].endMinute, 24 * 60);
  assert.equal(yesterday.sleepBlocks[0].open, false);
  assert.equal(yesterday.sleepBlocks[0].label, "noite");
  assert.equal(yesterday.totals.sleepMs, 3_600_000);

  const today = dayJournal(entries, d(2026, 8, 28), now);
  assert.equal(today.sleepBlocks[0].startMinute, 0);
  assert.equal(today.sleepBlocks[0].endMinute, 2 * 60);
  assert.equal(today.sleepBlocks[0].open, true);
  assert.equal(today.totals.sleepMs, 2 * 3_600_000);
  assert.equal(today.awakeGaps.length, 0);
});

test("an open feed on today runs to now", () => {
  const start = d(2026, 8, 28, 15, 0);
  const now = d(2026, 8, 28, 15, 12);
  const entries: LogEntry[] = [
    {
      id: "feed",
      kind: "breast",
      startedAt: start.toISOString(),
      endedAt: null,
      runs: [{ side: "left", startedAt: start.toISOString(), endedAt: null }],
      note: "",
    },
  ];
  const journal = dayJournal(entries, d(2026, 8, 28), now);
  assert.equal(journal.eventRows[0].open, true);
  assert.equal(journal.eventRows[0].minute, 15 * 60);
  assert.equal(journal.eventRows[0].endMinute, 15 * 60 + 12);
  assert.equal(journal.totals.feedCount, 1);
  assert.equal(journal.totals.feedMs, 12 * 60_000);
});

test("today with no sleeps shows early toNow gap; past empty day has no gaps and zero totals", () => {
  const today = dayJournal([], d(2026, 8, 28), d(2026, 8, 28, 1, 0));
  assert.deepEqual(gapMinutes(today.awakeGaps), [
    { startMinute: 0, endMinute: 60, toNow: true },
  ]);

  const past = dayJournal([], d(2026, 8, 27), d(2026, 8, 28, 15, 0));
  assert.equal(past.awakeGaps.length, 0);
  assert.equal(past.totals.sleepMs, 0);
  assert.equal(past.totals.napCount, 0);
  assert.equal(past.totals.nightSleepCount, 0);
  assert.equal(past.totals.nightSleepMs, 0);
  assert.ok(past.now === null);
  assert.equal(past.week.length, 7);
});

test("a sleep's pause is left out of the day's sleep total but not off the bar", () => {
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 28, 18);
  const paused: LogEntry = {
    ...(sleep("s", d(2026, 8, 28, 10), d(2026, 8, 28, 12)) as Extract<LogEntry, { kind: "sleep" }>),
    pausedMs: 30 * 60_000,
  };
  const journal = dayJournal([paused], day, now);
  assert.equal(journal.totals.sleepMs, 90 * 60_000);
  assert.equal(journal.sleepBlocks[0]?.startMinute, 600);
  assert.equal(journal.sleepBlocks[0]?.endMinute, 720);
});

test("a timed custom entry started this very second is already a running row, and a stopped empty one is not", () => {
  const now = d(2026, 8, 28, 22, 5, 0);
  const running: LogEntry = {
    id: "bath-open",
    kind: "custom",
    mode: "timer",
    typeId: "bath",
    startedAt: now.toISOString(),
    endedAt: null,
    note: "",
  };
  const stoppedAtOnce: LogEntry = {
    ...running,
    id: "bath-empty",
    endedAt: now.toISOString(),
  };
  const rows = dayJournal([running, stoppedAtOnce], d(2026, 8, 28), now).eventRows;
  assert.equal(rows.find((row) => row.id === "bath-open")?.open, true);
  assert.equal(rows.find((row) => row.id === "bath-empty"), undefined);
});

// Clock minutes, not elapsed ones, on the days the clocks change (25 hours on 2026-10-25 and 23 on
// 2026-03-29 in Europe/Lisbon; in a zone without DST these are ordinary days and still hold).
function timer(id: string, start: Date, end: Date | null): LogEntry {
  return {
    id,
    kind: "custom",
    mode: "timer",
    typeId: "bath",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    note: "",
  };
}

test("on the 25-hour day a late timed entry stays on that day, and the next day does not hold it", () => {
  const now = d(2026, 9, 27, 12);
  const entries = [timer("bath", d(2026, 9, 25, 23, 30), d(2026, 9, 25, 23, 50))];
  const on25 = dayJournal(entries, d(2026, 9, 25), now).eventRows.find((r) => r.id === "bath");
  assert.ok(on25);
  assert.equal(on25.minute, 23 * 60 + 30);
  assert.equal(on25.endMinute, 23 * 60 + 50);
  assert.equal(
    dayJournal(entries, d(2026, 9, 26), now).eventRows.some((r) => r.id === "bath"),
    false,
  );
});

test("on the 25-hour day clock minutes stay on the 0 to 1440 track", () => {
  const now = d(2026, 9, 27, 12);
  const journal = dayJournal(
    [
      { id: "nappy", kind: "diaper", at: d(2026, 9, 25, 23, 40).toISOString(), condition: "wet", note: "" },
      sleep("nap", d(2026, 9, 25, 22), d(2026, 9, 25, 23, 30)),
      sleep("night", d(2026, 9, 25, 23, 45), d(2026, 9, 26, 6)),
    ],
    d(2026, 9, 25),
    now,
  );
  assert.equal(journal.eventRows.find((r) => r.id === "nappy")?.minute, 23 * 60 + 40);
  const nap = journal.sleepBlocks.find((b) => b.id === "nap");
  assert.equal(nap?.startMinute, 22 * 60);
  assert.equal(nap?.endMinute, 23 * 60 + 30);
  assert.equal(journal.sleepBlocks.find((b) => b.id === "night")?.endMinute, 1440);
  for (const block of journal.sleepBlocks) {
    assert.ok(block.startMinute >= 0 && block.endMinute <= 1440);
  }
});

test("the clocks going back repeat an hour: a span across it never ends before it starts", () => {
  const journal = dayJournal(
    [sleep("night", d(2026, 9, 25, 1, 30), d(2026, 9, 25, 2, 30))],
    d(2026, 9, 25),
    d(2026, 9, 27, 12),
  );
  const [block] = journal.sleepBlocks;
  assert.ok(block);
  assert.ok(block.endMinute >= block.startMinute);
  assert.ok(block.endMinute <= 1440);
});

test("on the 23-hour day a timer that runs past midnight is on the next day only after midnight", () => {
  const now = d(2026, 2, 31, 12);
  const entries = [timer("bath", d(2026, 2, 29, 23, 50), d(2026, 2, 30, 0, 10))];
  const on29 = dayJournal(entries, d(2026, 2, 29), now).eventRows.find((r) => r.id === "bath");
  assert.ok(on29);
  assert.equal(on29.minute, 23 * 60 + 50);
  assert.equal(on29.endMinute, 1440);
  const on30 = dayJournal(entries, d(2026, 2, 30), now).eventRows.find((r) => r.id === "bath");
  assert.ok(on30);
  assert.equal(on30.minute, 0);
  assert.equal(on30.endMinute, 10);

  // Starting at 00:10 on the 30th, it is not on the 29th (the fixed 24h window reached 00:00 + 24h).
  const later = [timer("late", d(2026, 2, 30, 0, 10), d(2026, 2, 30, 0, 30))];
  assert.equal(
    dayJournal(later, d(2026, 2, 29), now).eventRows.some((r) => r.id === "late"),
    false,
  );
});

test("the now marker reads the wall clock on a DST day", () => {
  assert.equal(
    dayJournal([], d(2026, 9, 25), d(2026, 9, 25, 23, 40)).now?.minute,
    23 * 60 + 40,
  );
});

// The clocks go back at 02:00 on 2026-10-25 in Europe/Lisbon, so 01:00 to 01:59 happens twice. These
// instants are counted from midnight, so on that day they are the second pass (01:40 is 160 minutes
// in), and in a zone without DST they are an ordinary 02:40.
const MINUTE_MS = 60_000;
const fallDay = d(2026, 9, 25);
const afterMidnight = (minutes: number) => fallDay.getTime() + minutes * MINUTE_MS;

test("minuteOfDay never goes back, not even through the hour the clocks repeat", () => {
  let last = 0;
  for (let ms = fallDay.getTime(); ms <= dayEndMs(fallDay); ms += 5 * MINUTE_MS) {
    const minute = minuteOfDay(ms, fallDay);
    assert.ok(minute >= last, `${new Date(ms).toString()} read ${minute} after ${last}`);
    assert.ok(minute <= 1440);
    last = minute;
  }
  assert.equal(last, 1440);
});

test("a span from the first pass of the repeated hour into the second keeps its order", () => {
  const first = d(2026, 9, 25, 1, 55);
  const journal = dayJournal(
    [sleep("night", first, new Date(first.getTime() + 30 * MINUTE_MS))],
    fallDay,
    d(2026, 9, 27, 12),
  );
  const [block] = journal.sleepBlocks;
  assert.ok(block);
  assert.ok(block.endMinute >= block.startMinute);
  // The labels come from the instants themselves, so they stay the real half hour.
  assert.equal(block.startMs, first.getTime());
  assert.equal(block.endMs - block.startMs, 30 * MINUTE_MS);
});

test("a sleep in the second pass of the repeated hour keeps its real start and end", () => {
  const start = afterMidnight(160);
  const end = afterMidnight(190);
  const journal = dayJournal(
    [sleep("night", new Date(start), new Date(end))],
    fallDay,
    d(2026, 9, 27, 12),
  );
  const [block] = journal.sleepBlocks;
  assert.ok(block);
  assert.equal(block.startMs, start);
  assert.equal(block.endMs, end);
  assert.equal(journal.totals.sleepMs, 30 * MINUTE_MS);
});

test("an event in the second pass of the repeated hour keeps its real instant", () => {
  const at = afterMidnight(150);
  const journal = dayJournal(
    [{ id: "nappy", kind: "diaper", at: new Date(at).toISOString(), condition: "wet", note: "" }],
    fallDay,
    d(2026, 9, 27, 12),
  );
  assert.equal(journal.eventRows.find((row) => row.id === "nappy")?.atMs, at);
});

test("an awake gap is measured in real time, also when it starts in the second pass", () => {
  const journal = dayJournal(
    [
      sleep("a", new Date(afterMidnight(60)), new Date(afterMidnight(160))),
      sleep("b", new Date(afterMidnight(210)), new Date(afterMidnight(260))),
    ],
    fallDay,
    d(2026, 9, 27, 12),
  );
  const [gap] = journal.awakeGaps;
  assert.ok(gap);
  assert.equal(gap.endMs - gap.startMs, 50 * MINUTE_MS);
});

const HOUR_MS = 3_600_000;
const MIN_MS = 60_000;

test("the day's total counts naps and night alike, while the nap count leaves a night sleep out", () => {
  const now = d(2026, 8, 29);
  const entries = [
    sleep("nap", d(2026, 8, 28, 10), d(2026, 8, 28, 11)),
    // Marked as a nap by the parent although it starts at night; marked night at midday.
    sleep("marked-nap", d(2026, 8, 28, 22), d(2026, 8, 28, 22, 30), "nap"),
    sleep("marked-night", d(2026, 8, 28, 12), d(2026, 8, 28, 12, 20), "night"),
    sleep("evening", d(2026, 8, 28, 20), d(2026, 8, 28, 21), "night"),
  ];
  const { totals } = dayJournal(entries, d(2026, 8, 28), now);
  assert.equal(totals.napCount, 2);
  assert.equal(totals.napMs, HOUR_MS + 30 * MIN_MS);
  assert.equal(totals.sleepMs, HOUR_MS + 30 * MIN_MS + 20 * MIN_MS + HOUR_MS);
});

test("a sleep the parent did not mark is a nap or a night sleep by its start hour", () => {
  const now = d(2026, 8, 29);
  const entries = [
    sleep("a", d(2026, 8, 28, 7, 0), d(2026, 8, 28, 8, 0)),
    sleep("b", d(2026, 8, 28, 18, 59), d(2026, 8, 28, 19, 30)),
    sleep("c", d(2026, 8, 28, 19, 0), d(2026, 8, 28, 19, 30)),
    sleep("d", d(2026, 8, 28, 2, 0), d(2026, 8, 28, 3, 0)),
  ];
  const { totals } = dayJournal(entries, d(2026, 8, 28), now);
  assert.equal(totals.napCount, 2);
  // "d" (02:00) is last night's; "c" (19:00) is a night sleep too, but after the day's first nap.
  assert.equal(totals.nightSleepCount, 1);
  assert.equal(totals.nightSleepMs, HOUR_MS);
});

// Hoje showed "Noite 19:00 – 04:19" and "Noite 04:42 – 07:32", neither marked, and Dia read 0.
test("unmarked night sleeps across midnight count whole in the next day's Sono noturno", () => {
  const now = d(2026, 10, 12, 17, 37);
  const entries = [
    sleep("nap11", d(2026, 10, 11, 15), d(2026, 10, 11, 16)),
    sleep("bed", d(2026, 10, 11, 19), d(2026, 10, 12, 4, 19)),
    sleep("small-hours", d(2026, 10, 12, 4, 42), d(2026, 10, 12, 7, 32)),
    sleep("nap12", d(2026, 10, 12, 10, 17), d(2026, 10, 12, 11, 21)),
  ];
  const { totals } = dayJournal(entries, d(2026, 10, 12), now);
  assert.equal(totals.nightSleepCount, 2);
  assert.equal(totals.nightSleepMs, 9 * HOUR_MS + 19 * MIN_MS + 2 * HOUR_MS + 50 * MIN_MS);
});

// A typical two days: naps on the 27th, a night broken by a feed, naps on the 28th, the next night.
const twoDays = [
  sleep("nap27", d(2026, 8, 27, 15), d(2026, 8, 27, 16, 30), "nap"),
  sleep("bed", d(2026, 8, 27, 18, 30), d(2026, 8, 27, 23), "night"),
  sleep("small-hours", d(2026, 8, 27, 23, 30), d(2026, 8, 28, 6, 45), "night"),
  sleep("nap28", d(2026, 8, 28, 9, 30), d(2026, 8, 28, 10, 30), "nap"),
  sleep("tonight", d(2026, 8, 28, 19), d(2026, 8, 29, 6), "night"),
];

test("the night before a day runs from the last nap of the day before to the day's first nap", () => {
  const now = d(2026, 8, 30, 12);
  assert.deepEqual(nightBounds(twoDays, d(2026, 8, 28), now), {
    fromMs: d(2026, 8, 27, 16, 30).getTime(),
    toMs: d(2026, 8, 28, 9, 30).getTime(),
  });
  // No clock cut: the 18:30 bedtime and the sleep past 06:00 count whole; tonight does not.
  assert.deepEqual(nightSleepForDay(twoDays, d(2026, 8, 28), now), {
    count: 2,
    ms: 4.5 * HOUR_MS + 7.25 * HOUR_MS,
  });
  // Tonight is the next day's night.
  assert.deepEqual(nightSleepForDay(twoDays, d(2026, 8, 29), now), { count: 1, ms: 11 * HOUR_MS });
  assert.equal(dayJournal(twoDays, d(2026, 8, 28), now).totals.nightSleepCount, 2);
});

test("a day with no nap on either side falls back to the calendar edges", () => {
  const now = d(2026, 8, 30, 12);
  const entries = [
    sleep("before", d(2026, 8, 27, 2), d(2026, 8, 27, 5), "night"),
    sleep("last-night", d(2026, 8, 27, 21), d(2026, 8, 28, 6), "night"),
    sleep("evening", d(2026, 8, 28, 20), d(2026, 8, 28, 23), "night"),
    sleep("next", d(2026, 8, 29, 1), d(2026, 8, 29, 4), "night"),
  ];
  assert.deepEqual(nightBounds(entries, d(2026, 8, 28), now), {
    fromMs: d(2026, 8, 27).getTime(),
    toMs: d(2026, 8, 29).getTime(),
  });
  // From the start of the 27th to the end of the 28th: three of the four.
  assert.deepEqual(nightSleepForDay(entries, d(2026, 8, 28), now), { count: 3, ms: 15 * HOUR_MS });
});

test("an open night sleep counts up to now, and a pause is left out", () => {
  const entries = [
    sleep("nap27", d(2026, 8, 27, 15), d(2026, 8, 27, 16), "nap"),
    sleep("paused", d(2026, 8, 27, 19), d(2026, 8, 27, 23), "night", 30 * MIN_MS),
    sleep("open", d(2026, 8, 28, 0), null, "night"),
  ];
  assert.deepEqual(nightSleepForDay(entries, d(2026, 8, 28), d(2026, 8, 28, 3)), {
    count: 2,
    ms: 3.5 * HOUR_MS + 3 * HOUR_MS,
  });
  // A night sleep that has only just started has no length yet, but is there.
  assert.deepEqual(nightSleepForDay(entries, d(2026, 8, 28), d(2026, 8, 28, 0)), {
    count: 2,
    ms: 3.5 * HOUR_MS,
  });
});

test("the last nap of the day before is the latest to start, and an open one closes at now", () => {
  const entries = [
    sleep("late", d(2026, 8, 27, 17), null, "nap"),
    sleep("early", d(2026, 8, 27, 9), d(2026, 8, 27, 10), "nap"),
  ];
  const now = d(2026, 8, 27, 17, 40);
  assert.equal(nightBounds(entries, d(2026, 8, 28), now).fromMs, now.getTime());
});
