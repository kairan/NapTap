import assert from "node:assert/strict";
import { test } from "vitest";
import type { JournalEventRow, JournalSleepBlock } from "@/naptap/domain/journal-layout.ts";
import { sideLetter, t } from "@/naptap/i18n.ts";
import { formatClock, formatSummaryDuration } from "@/naptap/domain/time.ts";
import type { BreastEntry, LogEntry } from "@/naptap/domain/types.ts";
import {
  feedNoun,
  journalTitle,
  napNoun,
  nightSleepNoun,
  sleepAriaName,
  spanAriaName,
  spanFace,
  spanMs,
  weekdayNames,
} from "./journal-labels.ts";

const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0);

test("napNoun and feedNoun are singular for one", () => {
  assert.equal(napNoun("pt", 1), "soneca");
  assert.equal(napNoun("pt", 3), "sonecas");
  assert.equal(napNoun("en", 0), "naps");
  assert.equal(nightSleepNoun("pt", 1), "sono noturno");
  assert.equal(nightSleepNoun("pt", 2), "sonos noturnos");
  assert.equal(feedNoun("en", 1), "feed");
  assert.equal(feedNoun("en", 0), "feeds");
});

test("weekdayNames follows the locale", () => {
  assert.equal(weekdayNames("pt")[0], "dom");
  assert.equal(weekdayNames("en")[0], "sun");
});

test("journalTitle drops the weekday's today prefix only for today", () => {
  const now = at(15);
  const today = journalTitle(at(0), now, "pt");
  assert.equal(today.today, true);
  assert.ok(!today.title.startsWith(t("pt", "date.today")));
  const other = journalTitle(new Date(2026, 8, 20), now, "pt");
  assert.equal(other.today, false);
});

const nap: JournalSleepBlock = {
  id: "n",
  kind: "nap",
  startMinute: 600,
  endMinute: 660,
  startMs: at(10).getTime(),
  endMs: at(11).getTime(),
  open: false,
};

test("sleepAriaName carries the label, the span and the length", () => {
  const name = sleepAriaName([], nap, "pt");
  assert.equal(
    name,
    `${t("pt", "journal.nap")}, ${formatClock(at(10))} – ${formatClock(at(11))}, ${formatSummaryDuration(3_600_000)}`,
  );
});

test("sleepAriaName of a finished night holds both names a block can draw", () => {
  const night: JournalSleepBlock = { ...nap, kind: "night" };
  assert.equal(sleepAriaName([], night, "pt"), "Sono, Noite, 10:00 – 11:00, 1h");
  assert.equal(sleepAriaName([], night, "en"), "Sleep, Night, 10:00 – 11:00, 1h");
});

test("sleepAriaName of an open block says it is in progress", () => {
  const name = sleepAriaName([], { ...nap, open: true }, "pt");
  assert.equal(
    name,
    `${t("pt", "journal.nap")}, ${formatClock(at(10))}, ${t("pt", "timer.inProgress")}, ${formatSummaryDuration(3_600_000)}`,
  );
});

const feedRow: JournalEventRow = {
  id: "f",
  kind: "breast",
  minute: 600,
  atMs: at(10).getTime(),
  endMinute: 620,
  endMs: at(10, 20).getTime(),
};
const feed: BreastEntry = {
  id: "f",
  kind: "breast",
  startedAt: at(10).toISOString(),
  endedAt: at(10, 20).toISOString(),
  runs: [
    { side: "left", startedAt: at(10).toISOString(), endedAt: at(10, 8).toISOString() },
    { side: "right", startedAt: at(10, 12).toISOString(), endedAt: at(10, 20).toISOString() },
  ],
  note: "",
};

test("a feed's span length leaves the pause out", () => {
  assert.equal(spanMs([feed], feedRow, at(12).getTime()), 16 * 60_000);
});

test("a running side counts up to now, cut at the row's end", () => {
  const running: BreastEntry = {
    ...feed,
    endedAt: null,
    runs: [{ side: "left", startedAt: at(10).toISOString(), endedAt: null }],
  };
  const row = { ...feedRow, endMs: at(10, 5).getTime() };
  assert.equal(spanMs([running], row, at(12).getTime()), 5 * 60_000);
});

test("a timer's span length runs straight", () => {
  const row: JournalEventRow = { ...feedRow, kind: "custom", typeId: "t" };
  const entries: LogEntry[] = [];
  assert.equal(spanMs(entries, row, at(12).getTime()), 20 * 60_000);
});

test("spanFace shows only the last side of a feed, else the title", () => {
  assert.equal(spanFace([feed], feedRow, "Mama", "pt"), sideLetter("right", "pt"));
  assert.equal(spanFace([], feedRow, "Mama", "pt"), "Mama");
});

test("spanAriaName keeps the whole title, the clocks and the length", () => {
  assert.equal(
    spanAriaName(feedRow, "Mama", "20min", "pt"),
    `Mama, ${formatClock(at(10))} – ${formatClock(at(10, 20))}, 20min`,
  );
  assert.equal(
    spanAriaName({ ...feedRow, open: true }, "Mama", "", "pt"),
    `Mama, ${formatClock(at(10))}, ${t("pt", "timer.inProgress")}`,
  );
});
