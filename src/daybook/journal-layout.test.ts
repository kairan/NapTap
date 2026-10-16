import assert from "node:assert/strict";
import { test } from "vitest";
import { dayJournal } from "./journal-layout.ts";
import type { DaybookEntry } from "./types.ts";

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

function sleep(
  id: string,
  start: Date,
  end: Date | null,
): DaybookEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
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
  assert.deepEqual(journal.awakeGaps, [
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
  assert.deepEqual(kept.awakeGaps, [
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
  const entries: DaybookEntry[] = [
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
  const entries: DaybookEntry[] = [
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
  const day28Entries: DaybookEntry[] = [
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
  assert.equal(j28.totals.sleepCount, 3);
  assert.equal(j28.totals.sleepMs, 5_400_000 + 7_200_000);
  assert.equal(j28.totals.feedCount, 1);
  assert.equal(j28.totals.feedMs, 600_000);
  assert.equal(j28.totals.diaperCount, 2);

  const j27 = dayJournal([overnight], d(2026, 8, 27), now);
  assert.equal(j27.totals.sleepCount, 1);
  assert.equal(j27.totals.sleepMs, 3_600_000);
});

test("week has seven keys ending today while the selected day is inside it; empty days zero sleep", () => {
  const entries = [
    sleep("s", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
  ];
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 29);
  const journal = dayJournal(entries, day, now);
  assert.equal(journal.week.length, 7);
  // Yesterday is selected and today is still in the strip, so the parent can step back.
  assert.equal(journal.week[6].key, "2026-09-29");
  assert.equal(journal.week[0].key, "2026-09-23");
  assert.equal(journal.week[5].key, "2026-09-28");
  assert.equal(journal.week[5].sleepMs, journal.totals.sleepMs);
  assert.equal(journal.week[6].sleepMs, 0);
  assert.equal(journal.totals.sleepMs, 3_600_000);
});

test("an older selected day sits mid-window, so the strip can step back and forward", () => {
  const journal = dayJournal([], d(2026, 8, 10), d(2026, 8, 29));
  assert.deepEqual(
    journal.week.map((item) => item.key),
    [
      "2026-09-07",
      "2026-09-08",
      "2026-09-09",
      "2026-09-10",
      "2026-09-11",
      "2026-09-12",
      "2026-09-13",
    ],
  );
});

test("the oldest day of the last week can be selected to reach the week before", () => {
  const now = d(2026, 8, 29);
  const first = dayJournal([], now, now);
  assert.equal(first.week[0].key, "2026-09-23");
  const back = dayJournal([], d(2026, 8, 23), now);
  assert.equal(back.week[0].key, "2026-09-20");
  assert.equal(back.week[6].key, "2026-09-26");
});

test("the strip stops at today for the last few days", () => {
  const now = d(2026, 8, 29);
  assert.equal(dayJournal([], d(2026, 8, 26), now).week[6].key, "2026-09-29");
  assert.equal(dayJournal([], d(2026, 8, 25), now).week[6].key, "2026-09-28");
});

test("today awake gaps: toNow after last sleep, omitted when short, none during open sleep", () => {
  const day = d(2026, 8, 28);
  const afterSleep = dayJournal(
    [sleep("s", d(2026, 8, 28, 6, 0), d(2026, 8, 28, 8, 0))],
    day,
    d(2026, 8, 28, 10, 0),
  );
  assert.deepEqual(afterSleep.awakeGaps, [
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
  assert.deepEqual(journal.awakeGaps, [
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
  assert.deepEqual(journal.awakeGaps, [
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
  const entries: DaybookEntry[] = [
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
  assert.deepEqual(today.awakeGaps, [
    { startMinute: 0, endMinute: 60, toNow: true },
  ]);

  const past = dayJournal([], d(2026, 8, 27), d(2026, 8, 28, 15, 0));
  assert.equal(past.awakeGaps.length, 0);
  assert.equal(past.totals.sleepMs, 0);
  assert.equal(past.totals.sleepCount, 0);
  assert.ok(past.now === null);
  assert.equal(past.week.length, 7);
});

test("a sleep's pause is left out of the day's sleep total but not off the bar", () => {
  const day = d(2026, 8, 28);
  const now = d(2026, 8, 28, 18);
  const paused: DaybookEntry = {
    ...(sleep("s", d(2026, 8, 28, 10), d(2026, 8, 28, 12)) as Extract<DaybookEntry, { kind: "sleep" }>),
    pausedMs: 30 * 60_000,
  };
  const journal = dayJournal([paused], day, now);
  assert.equal(journal.totals.sleepMs, 90 * 60_000);
  assert.equal(journal.sleepBlocks[0]?.startMinute, 600);
  assert.equal(journal.sleepBlocks[0]?.endMinute, 720);
});

test("a timed custom entry started this very second is already a running row, and a stopped empty one is not", () => {
  const now = d(2026, 8, 28, 22, 5, 0);
  const running: DaybookEntry = {
    id: "bath-open",
    kind: "custom",
    mode: "timer",
    typeId: "bath",
    startedAt: now.toISOString(),
    endedAt: null,
    note: "",
  };
  const stoppedAtOnce: DaybookEntry = {
    ...running,
    id: "bath-empty",
    endedAt: now.toISOString(),
  };
  const rows = dayJournal([running, stoppedAtOnce], d(2026, 8, 28), now).eventRows;
  assert.equal(rows.find((row) => row.id === "bath-open")?.open, true);
  assert.equal(rows.find((row) => row.id === "bath-empty"), undefined);
});
