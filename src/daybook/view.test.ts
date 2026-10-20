import assert from "node:assert/strict";
import { test } from "vitest";
import {
  addEventType,
  createCustomEntry,
  startCustomTimer,
  stopCustomTimer,
  createInstant,
  pauseBreast,
  saveTimed,
  startSide,
  startSleep,
  stopSleep,
} from "./log.ts";
import { sampleState } from "./sample.ts";
import { emptyState } from "./storage.ts";
import type { DaybookEntry } from "./types.ts";
import {
  ageLine,
  applyKindFilter,
  circleLabel,
  dateLine,
  dayBounds,
  daySummary,
  filterStripDay,
  homeRows,
  kindFilterActive,
  lastRunLabel,
  predictionCopy,
  shiftDay,
  stripDay,
  todayCounts,
  timelineDays,
  toggleKindFilter,
  type HomeRow,
  type StripDay,
} from "./view.ts";

const monday = new Date(2026, 8, 28, 12, 0);
const birthDate = "2026-04-22";

function entriesFrom(state: ReturnType<typeof emptyState>): DaybookEntry[] {
  return state.entries;
}

test("circleLabel is null when a kind has never been logged", () => {
  assert.ok(circleLabel([], "sleep", monday, "pt") === null);
  assert.ok(circleLabel([], "medicine", monday, "en") === null);
});

test("circleLabel shows under one minute ago for a sleep that ended thirty seconds ago", () => {
  const start = new Date(2026, 8, 28, 11, 0, 0);
  const end = new Date(2026, 8, 28, 11, 59, 30);
  const now = new Date(2026, 8, 28, 12, 0, 0);
  let state = startSleep(emptyState(), start);
  state = stopSleep(state, state.entries[0].id, end);
  assert.equal(
    circleLabel(entriesFrom(state), "sleep", now, "pt"),
    "há <1min",
  );
  assert.equal(
    circleLabel(entriesFrom(state), "sleep", now, "en"),
    "<1min ago",
  );
});

test("circleLabel shows four days five hours ago for an older completed sleep", () => {
  const start = new Date(2026, 8, 24, 6, 0, 0);
  const end = new Date(2026, 8, 24, 7, 0, 0);
  const now = new Date(2026, 8, 28, 12, 0, 0);
  let state = startSleep(emptyState(), start);
  state = stopSleep(state, state.entries[0].id, end);
  assert.equal(
    circleLabel(entriesFrom(state), "sleep", now, "pt"),
    "há 4d 5h",
  );
  assert.equal(
    circleLabel(entriesFrom(state), "sleep", now, "en"),
    "4d 5h ago",
  );
});

test("circleLabel shows ago text for the latest completed sleep", () => {
  const start = new Date(2026, 8, 28, 7, 0, 0);
  const end = new Date(2026, 8, 28, 9, 35, 0);
  const now = new Date(2026, 8, 28, 12, 0, 0);
  let state = startSleep(emptyState(), start);
  state = stopSleep(state, state.entries[0].id, end);
  assert.equal(
    circleLabel(entriesFrom(state), "sleep", now, "pt"),
    "há 2h 25min",
  );
  assert.equal(
    circleLabel(entriesFrom(state), "sleep", now, "en"),
    "2h 25min ago",
  );
});

test("lastRunLabel skips a sleep or feed that ends after now, and names the side of the one before", () => {
  const now = new Date(2026, 8, 28, 12, 0, 0);
  const at = (h: number, m = 0) => new Date(2026, 8, 28, h, m, 0).toISOString();
  const entries: DaybookEntry[] = [
    { id: "s1", kind: "sleep", startedAt: at(9), endedAt: at(10, 30), note: "" },
    { id: "s2", kind: "sleep", startedAt: at(13), endedAt: at(14), note: "" },
    {
      id: "b1",
      kind: "breast",
      startedAt: at(11),
      endedAt: at(11, 20),
      runs: [{ side: "right", startedAt: at(11), endedAt: at(11, 20) }],
      note: "",
    },
    {
      id: "b2",
      kind: "breast",
      startedAt: at(15),
      endedAt: at(15, 10),
      runs: [{ side: "left", startedAt: at(15), endedAt: at(15, 10) }],
      note: "",
    },
  ];
  assert.deepEqual(lastRunLabel(entries, "sleep", now, "pt"), { ago: "há 1h 30min", side: null });
  assert.deepEqual(lastRunLabel(entries, "breast", now, "pt"), { ago: "há 40min", side: "D" });
  assert.ok(lastRunLabel(entries.filter((e) => e.id === "s2"), "sleep", now, "pt") === null);
});

test("circleLabel shows live sleep duration without ago", () => {
  const start = new Date(2026, 8, 28, 11, 30, 0);
  const state = startSleep(emptyState(), start);
  assert.equal(
    circleLabel(entriesFrom(state), "sleep", monday, "pt"),
    "30min",
  );
});

test("circleLabel shows a running breast side under sixty seconds", () => {
  const start = new Date(2026, 8, 28, 11, 59, 16);
  const state = startSide(emptyState(), "left", start);
  assert.equal(
    circleLabel(entriesFrom(state), "breast", monday, "pt"),
    "44 s (E)",
  );
  assert.equal(
    circleLabel(entriesFrom(state), "breast", monday, "en"),
    "44 sec (L)",
  );
});

test("circleLabel ends with the completed breast side letter", () => {
  const start = new Date(2026, 8, 27, 10, 0, 0);
  const end = new Date(2026, 8, 27, 10, 10, 0);
  let state = startSide(emptyState(), "right", start);
  const breast = state.entries.find((entry) => entry.kind === "breast");
  assert.ok(breast);
  state = pauseBreast(state, breast.id, end);
  state = saveTimed(state, breast.id, { note: "", startedAt: breast.startedAt }, end);
  const now = new Date(2026, 8, 28, 12, 0, 0);
  const label = circleLabel(entriesFrom(state), "breast", now, "pt");
  assert.ok(label?.endsWith("(D)"));
  const englishLabel = circleLabel(entriesFrom(state), "breast", now, "en");
  assert.ok(englishLabel?.endsWith("(R)"));
});

test("circleLabel keeps an open paused breast instead of an older completed feed", () => {
  const oldStart = new Date(2026, 8, 27, 10, 0, 0);
  const oldEnd = new Date(2026, 8, 27, 10, 10, 0);
  let state = startSide(emptyState(), "right", oldStart);
  const first = state.entries.find((entry) => entry.kind === "breast");
  assert.ok(first);
  state = pauseBreast(state, first.id, oldEnd);
  state = saveTimed(state, first.id, { note: "", startedAt: first.startedAt }, oldEnd);
  const openStart = new Date(2026, 8, 28, 11, 59, 16);
  state = startSide(state, "left", openStart);
  const open = state.entries.find(
    (entry) => entry.kind === "breast" && entry.endedAt === null,
  );
  assert.ok(open);
  state = pauseBreast(state, open.id, monday);
  assert.equal(circleLabel(entriesFrom(state), "breast", monday, "pt"), "44 s (E)");
  assert.equal(circleLabel(entriesFrom(state), "breast", monday, "en"), "44 sec (L)");
});

test("dateLine matches the spec on Monday 28 Sep 2026", () => {
  assert.equal(dateLine(monday, monday, "pt"), "Hoje, segunda, 28 set.");
  assert.equal(dateLine(monday, monday, "en"), "Today, Monday, 28 Sep.");
});

test("ageLine matches the spec example and the empty birth line", () => {
  assert.equal(
    ageLine({ name: "", birthDate }, monday, "pt"),
    "Idade: 5m 6d (Sem. 23)",
  );
  assert.equal(
    ageLine({ name: "", birthDate }, monday, "en"),
    "Age: 5m 6d (Wk. 23)",
  );
  assert.equal(ageLine({ name: "", birthDate: null }, monday, "pt"), "Definir nascimento");
  assert.equal(ageLine({ name: "", birthDate: null }, monday, "en"), "Set birth date");
});

test("predictionCopy uses the spec strings without clock time", () => {
  const pt = predictionCopy("pt");
  const en = predictionCopy("en");
  assert.equal(pt.title, "Previsões de sono");
  assert.equal(pt.body, "A hora da soneca segue a idade do bebé.");
  assert.equal(en.title, "Sleep predictions");
  assert.equal(en.body, "Nap time follows the baby's age.");
  assert.match(pt.body, /^\D*(?<!\d:\d{2})/);
  assert.doesNotMatch(pt.body, /\d{1,2}:\d{2}/);
  assert.doesNotMatch(en.body, /\d/);
});

test("todayCounts omits zero kinds in spec order", () => {
  const entries: DaybookEntry[] = [
    ...Array.from({ length: 5 }, (_, index) => ({
      id: `sleep-${index}`,
      kind: "sleep" as const,
      startedAt: new Date(2026, 8, 28, 8 + index, 0).toISOString(),
      endedAt: new Date(2026, 8, 28, 9 + index, 0).toISOString(),
      note: "",
    })),
    ...Array.from({ length: 6 }, (_, index) => ({
      id: `breast-${index}`,
      kind: "breast" as const,
      startedAt: new Date(2026, 8, 28, 10, index).toISOString(),
      endedAt: new Date(2026, 8, 28, 10, index + 5).toISOString(),
      runs: [
        {
          side: "left" as const,
          startedAt: new Date(2026, 8, 28, 10, index).toISOString(),
          endedAt: new Date(2026, 8, 28, 10, index + 5).toISOString(),
        },
      ],
      note: "",
    })),
    {
      id: "medicine-1",
      kind: "medicine",
      at: new Date(2026, 8, 28, 13, 53).toISOString(),
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      note: "",
    },
  ];
  assert.deepEqual(todayCounts(entries, monday), [
    { kind: "sleep", count: 5 },
    { kind: "breast", count: 6 },
    { kind: "medicine", count: 1 },
  ]);
});

test("homeRows place open sessions above completed rows newest first", () => {
  const completedStart = new Date(2026, 8, 28, 8, 0, 0);
  const completedEnd = new Date(2026, 8, 28, 9, 0, 0);
  const openStart = new Date(2026, 8, 28, 11, 0, 0);
  let state = startSleep(emptyState(), completedStart);
  state = stopSleep(state, state.entries[0].id, completedEnd);
  state = startSleep(state, openStart);
  const rows = homeRows(state.entries, monday, monday, "pt");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].open, true);
  assert.equal(rows[1].open, false);
});

test("homeRows order two completed sleeps newest first below any open row", () => {
  const olderStart = new Date(2026, 8, 28, 8, 0, 0);
  const olderEnd = new Date(2026, 8, 28, 9, 0, 0);
  const newerStart = new Date(2026, 8, 28, 10, 0, 0);
  const newerEnd = new Date(2026, 8, 28, 11, 0, 0);
  const openStart = new Date(2026, 8, 28, 11, 30, 0);
  let state = startSleep(emptyState(), olderStart);
  state = stopSleep(state, state.entries[0].id, olderEnd);
  state = startSleep(state, newerStart);
  const newerSleep = state.entries.find(
    (entry) => entry.kind === "sleep" && entry.endedAt === null,
  );
  assert.ok(newerSleep);
  state = stopSleep(state, newerSleep.id, newerEnd);
  state = startSleep(state, openStart);
  const rows = homeRows(state.entries, monday, monday, "pt");
  assert.equal(rows.length, 3);
  assert.equal(rows[0].open, true);
  assert.equal(rows[1].open, false);
  assert.equal(rows[2].open, false);
  assert.equal(rows[1].timeLabel, "10:00 - 11:00");
  assert.equal(rows[2].timeLabel, "08:00 - 09:00");
});

test("homeRows show both open kinds with the newer start first", () => {
  const sleepStart = new Date(2026, 8, 28, 10, 0, 0);
  const breastStart = new Date(2026, 8, 28, 11, 0, 0);
  let state = startSleep(emptyState(), sleepStart);
  state = startSide(state, "left", breastStart);
  const rows = homeRows(state.entries, monday, monday, "pt");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].kind, "breast");
  assert.equal(rows[1].kind, "sleep");
});

test("homeRows show a daytime sleep with sun and duration", () => {
  const start = new Date(2026, 8, 28, 14, 41, 0);
  const end = new Date(2026, 8, 28, 16, 0, 0);
  let state = startSleep(emptyState(), start);
  state = stopSleep(state, state.entries[0].id, end);
  const row = homeRows(state.entries, end, end, "pt")[0];
  assert.equal(row.timeLabel, "14:41 - 16:00");
  assert.equal(row.valueLabel, "1h 19min");
  assert.equal(row.sun, true);
});

test("homeRows hide the sun for a sleep starting at twenty hundred", () => {
  const start = new Date(2026, 8, 28, 20, 0, 0);
  const state = startSleep(emptyState(), start);
  const row = homeRows(state.entries, monday, monday, "pt")[0];
  assert.equal(row.sun, false);
});

test("homeRows show an open breast row as in progress", () => {
  const start = new Date(2026, 8, 28, 10, 15, 0);
  const state = startSide(emptyState(), "left", start);
  const row = homeRows(state.entries, monday, monday, "pt")[0];
  assert.equal(row.timeLabel, "10:15");
  assert.equal(row.valueLabel, "Em curso");
  assert.equal(row.open, true);
  const englishRow = homeRows(state.entries, monday, monday, "en")[0];
  assert.equal(englishRow.valueLabel, "In progress");
});

test("homeRows show a completed right-only breast session", () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const end = new Date(2026, 8, 28, 10, 7, 10);
  let state = startSide(emptyState(), "right", start);
  const breast = state.entries.find((entry) => entry.kind === "breast");
  assert.ok(breast);
  state = pauseBreast(state, breast.id, end);
  state = saveTimed(state, breast.id, { note: "", startedAt: breast.startedAt }, end);
  const row = homeRows(state.entries, end, end, "pt")[0];
  assert.equal(row.valueLabel, "Direito: 7min 10 s");
  assert.equal(homeRows(state.entries, end, end, "en")[0].valueLabel, "Right: 7min 10 sec");
});

test("homeRows show a dirty diaper row from the spec", () => {
  const at = new Date(2026, 8, 28, 9, 30, 0);
  const savedAt = new Date(2026, 8, 28, 10, 0, 0);
  const state = createInstant(
    emptyState(),
    {
      kind: "diaper",
      condition: "dirty",
      at: at.toISOString(),
      note: "",
    },
    savedAt,
  );
  const row = homeRows(state.entries, monday, monday, "pt")[0];
  assert.equal(row.timeLabel, "09:30");
  assert.equal(row.valueLabel, "Suja");
  assert.equal(homeRows(state.entries, monday, monday, "en")[0].valueLabel, "Dirty");
});

test("homeRows show a health row titled Consulta", () => {
  const at = new Date(2026, 8, 28, 11, 0, 0);
  const savedAt = new Date(2026, 8, 28, 11, 5, 0);
  const state = createInstant(
    emptyState(),
    {
      kind: "health",
      title: "Consulta",
      at: at.toISOString(),
      note: "",
    },
    savedAt,
  );
  const row = homeRows(state.entries, monday, monday, "pt")[0];
  assert.equal(row.timeLabel, "11:00");
  assert.equal(row.nameLabel, "Consulta");
});

test("homeRows show a medicine row from the spec", () => {
  const at = new Date(2026, 8, 28, 13, 53, 0);
  const savedAt = new Date(2026, 8, 28, 14, 0, 0);
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    savedAt,
  );
  const row = homeRows(state.entries, monday, monday, "pt")[0];
  assert.equal(row.timeLabel, "13:53");
  assert.equal(row.valueLabel, "2 gotas");
  assert.equal(row.nameLabel, "Vitamina D");
  assert.equal(homeRows(state.entries, monday, monday, "en")[0].valueLabel, "2 drops");
});

test("timelineDays are newest first and always include today", () => {
  const yesterday = new Date(2026, 8, 27, 10, 0, 0);
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: yesterday.toISOString(),
      note: "",
    },
    yesterday,
  );
  const days = timelineDays(state.entries, monday, "all", null);
  assert.equal(days[0].key, "2026-09-28");
  assert.equal(days[1].key, "2026-09-27");
});

test("timelineDays hide other marks under the medicine filter", () => {
  const medicineAt = new Date(2026, 8, 27, 10, 0, 0);
  const sleepStart = new Date(2026, 8, 26, 14, 0, 0);
  let state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: medicineAt.toISOString(),
      note: "",
    },
    medicineAt,
  );
  state = startSleep(state, sleepStart);
  const filtered = timelineDays(state.entries, monday, "medicine", null);
  assert.equal(filtered.some((day) => day.key === "2026-09-26"), false);
  assert.equal(
    filtered.find((day) => day.key === "2026-09-27")?.marks.every((mark) => mark.kind === "medicine"),
    true,
  );
  const restored = timelineDays(state.entries, monday, "all", null);
  const sleepDay = restored.find((day) => day.key === "2026-09-26");
  assert.equal(sleepDay?.bars.some((bar) => bar.kind === "sleep"), true);
});

test("timelineDays place breast diaper and health marks on the same local day", () => {
  const breastStart = new Date(2026, 8, 28, 8, 0, 0);
  const breastEnd = new Date(2026, 8, 28, 8, 20, 0);
  const diaperAt = new Date(2026, 8, 28, 10, 0, 0);
  const healthAt = new Date(2026, 8, 28, 14, 0, 0);
  let state = startSide(emptyState(), "left", breastStart);
  const breast = state.entries.find((entry) => entry.kind === "breast");
  assert.ok(breast);
  state = pauseBreast(state, breast.id, breastEnd);
  state = saveTimed(state, breast.id, { note: "", startedAt: breast.startedAt }, breastEnd);
  state = createInstant(
    state,
    { kind: "diaper", condition: "wet", at: diaperAt.toISOString(), note: "" },
    diaperAt,
  );
  state = createInstant(
    state,
    { kind: "health", title: "Consulta", at: healthAt.toISOString(), note: "" },
    healthAt,
  );
  const day = timelineDays(state.entries, monday, "all", null, "pt").find(
    (strip) => strip.key === "2026-09-28",
  );
  assert.ok(day);
  const kinds = day!.marks.map((mark) => mark.kind).sort();
  assert.deepEqual(kinds, ["breast", "diaper", "health"]);
  assert.equal(day!.marks.find((mark) => mark.kind === "breast")?.minute, 8 * 60);
  assert.equal(day!.marks.find((mark) => mark.kind === "diaper")?.minute, 10 * 60);
  assert.equal(day!.marks.find((mark) => mark.kind === "health")?.minute, 14 * 60);
});

test("timelineDays label Monday 28 Sep 2026 with the weekday", () => {
  const day = timelineDays([], monday, "all", null, "pt")[0];
  assert.equal(day.weekday, "segunda");
  assert.equal(timelineDays([], monday, "all", null, "en")[0].weekday, "Monday");
});

test("timelineDays keep a pinned empty day at the top and omit later days", () => {
  const days = timelineDays([], monday, "all", "2026-09-20");
  assert.equal(days[0].key, "2026-09-20");
  assert.equal(days.some((day) => day.key === "2026-09-28"), false);
});

test("timelineDays omit September days when August is pinned", () => {
  const now = new Date(2026, 8, 28, 18, 9, 0);
  const days = timelineDays(sampleState().entries, now, "all", "2026-08-26");
  assert.equal(days[0].key, "2026-08-26");
  assert.equal(
    days.some((day) => day.key.startsWith("2026-09")),
    false,
  );
});

test("timelineDays extend an open sleep bar to now", () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const now = new Date(2026, 8, 28, 12, 30, 0);
  const state = startSleep(emptyState(), start);
  const day = timelineDays(state.entries, now, "all", null)[0];
  assert.equal(day.bars.length, 1);
  assert.equal(day.bars[0].startMinute, 10 * 60);
  assert.equal(day.bars[0].endMinute, 12 * 60 + 30);
  assert.equal(day.bars[0].open, true);
  assert.equal(day.bars[0].icon, true);
});

test("the Isaac day summary matches the expanded home", () => {
  const now = new Date(2026, 8, 28, 18, 9, 0);
  const state = sampleState();
  const summary = daySummary(state.entries, now, now, "pt");
  assert.deepEqual(
    summary.map((line) => line.kind),
    ["sleep", "breast", "medicine"],
  );
  assert.equal(summary[0].count, 5);
  assert.equal(summary[1].count, 8);
  assert.equal(summary[1].totalLabel, "1h 4min");
  assert.match(summary[1].detailLabel, /Esquerdo: 34min/);
  assert.match(summary[1].detailLabel, /Direito: 30min/);
  assert.equal(summary[2].count, 1);
  assert.equal(summary[2].totalLabel, "2 gotas");
  assert.equal(summary[2].detailLabel, "Vitamina D");
  const rows = homeRows(state.entries, now, now, "pt");
  assert.equal(rows.some((row) => row.timeLabel === "17:51 - 17:56"), true);
  assert.equal(rows.some((row) => row.valueLabel === "Direito: 5min 3 s"), true);
  assert.equal(rows.some((row) => row.timeLabel === "27 set., 19:48 - 02:44"), true);
  assert.equal(rows.some((row) => row.night && row.timeLabel.includes("05:23")), true);
  assert.equal(rows.some((row) => row.sun && row.timeLabel.includes("08:47")), true);
  assert.equal(rows.some((row) => row.kind === "diaper" || row.kind === "health"), false);
  assert.equal(circleLabel(state.entries, "sleep", now, "pt"), "há 2h 9min");
  assert.equal(ageLine(state.baby, now, "pt"), "Idade: 5m 6d (Sem. 23)");
});

test("timelineDays clip a sleep that crosses midnight per local day", () => {
  const start = new Date(2026, 8, 27, 23, 0, 0);
  const end = new Date(2026, 8, 28, 2, 0, 0);
  let state = startSleep(emptyState(), start);
  state = stopSleep(state, state.entries[0].id, end);
  const days = timelineDays(state.entries, end, "all", null);
  const firstDay = days.find((day) => day.key === "2026-09-27");
  const secondDay = days.find((day) => day.key === "2026-09-28");
  assert.equal(firstDay?.bars[0].startMinute, 23 * 60);
  assert.equal(firstDay?.bars[0].endMinute, 24 * 60);
  assert.equal(firstDay?.bars[0].open, false);
  assert.equal(firstDay?.bars[0].icon, true);
  assert.equal(secondDay?.bars[0].startMinute, 0);
  assert.equal(secondDay?.bars[0].endMinute, 2 * 60);
  assert.equal(secondDay?.bars[0].icon, false);
  assert.equal(secondDay?.bars[0].open, false);
});

test("a breast session crossing midnight appears on the start day strip only but overlaps both days in the list", () => {
  const start = new Date(2026, 8, 27, 23, 0, 0);
  const end = new Date(2026, 8, 28, 2, 0, 0);
  let state = startSide(emptyState(), "left", start);
  const breast = state.entries.find((entry) => entry.kind === "breast");
  assert.ok(breast);
  state = pauseBreast(state, breast.id, end);
  state = saveTimed(state, breast.id, { note: "", startedAt: breast.startedAt }, end);
  const days = timelineDays(state.entries, end, "all", null);
  const startDay = days.find((day) => day.key === "2026-09-27");
  const endDay = days.find((day) => day.key === "2026-09-28");
  assert.equal(startDay?.marks.some((mark) => mark.kind === "breast"), true);
  assert.equal(endDay?.marks.some((mark) => mark.kind === "breast"), false);
  const startDayBrowse = new Date(2026, 8, 27, 12, 0);
  const endDayBrowse = new Date(2026, 8, 28, 12, 0);
  assert.equal(homeRows(state.entries, startDayBrowse, end, "pt").some((row) => row.kind === "breast"), true);
  assert.equal(homeRows(state.entries, endDayBrowse, end, "pt").some((row) => row.kind === "breast"), true);
});

test("the Isaac strip keeps crib sleeps, breast spans, and a point dose", () => {
  const now = new Date(2026, 8, 28, 18, 9, 0);
  const day = timelineDays(sampleState().entries, now, "all", null, "pt").find(
    (strip) => strip.key === "2026-09-28",
  );
  assert.ok(day);
  const carried = day!.bars.find((bar) => bar.startMinute === 0);
  assert.equal(carried?.icon, false);
  const morning = day!.bars.find((bar) => bar.startMinute === 3 * 60 + 4);
  assert.equal(morning?.icon, true);
  assert.equal(morning?.open, false);
  const nap = day!.bars.find((bar) => bar.startMinute > 8 * 60 && bar.startMinute < 9 * 60);
  assert.equal(nap?.icon, false);
  const feeds = day!.marks.filter((mark) => mark.kind === "breast");
  assert.equal(feeds.length, 8);
  assert.equal(feeds.every((mark) => mark.endMinute !== null && mark.endMinute > mark.minute), true);
  const dose = day!.marks.find((mark) => mark.kind === "medicine");
  assert.ok(dose?.endMinute === null);
  assert.equal(Math.round(dose?.minute ?? 0), 13 * 60 + 54);
});

test("dateLine shows today yesterday and older days in Portuguese and English", () => {
  const today = new Date(2026, 8, 29, 12, 0);
  const yesterday = new Date(2026, 8, 28, 12, 0);
  const older = new Date(2026, 8, 22, 12, 0);
  assert.equal(dateLine(today, today, "pt"), "Hoje, terça, 29 set.");
  assert.equal(dateLine(today, today, "en"), "Today, Tuesday, 29 Sep.");
  assert.equal(dateLine(yesterday, today, "pt"), "Ontem, segunda, 28 set.");
  assert.equal(dateLine(yesterday, today, "en"), "Yesterday, Monday, 28 Sep.");
  assert.equal(dateLine(older, today, "pt"), "Terça, 22 set.");
  assert.equal(dateLine(older, today, "en"), "Tuesday, 22 Sep.");
});

test("homeRows and daySummary for a browsed past day exclude today-only entries", () => {
  const now = new Date(2026, 8, 28, 18, 9, 0);
  const yesterday = new Date(2026, 8, 27, 12, 0);
  const state = sampleState();
  const todayRows = homeRows(state.entries, now, now, "pt");
  const yesterdayRows = homeRows(state.entries, yesterday, now, "pt");
  assert.equal(todayRows.some((row) => row.timeLabel === "17:51 - 17:56"), true);
  assert.equal(yesterdayRows.some((row) => row.timeLabel === "17:51 - 17:56"), false);
  const todaySummary = daySummary(state.entries, now, now, "pt");
  const yesterdaySummary = daySummary(state.entries, yesterday, now, "pt");
  assert.equal(todaySummary.find((line) => line.kind === "medicine")?.count, 1);
  assert.equal(yesterdaySummary.find((line) => line.kind === "medicine"), undefined);
});

test("an overnight sleep appears on both the start day and the end day", () => {
  const start = new Date(2026, 8, 27, 23, 0, 0);
  const end = new Date(2026, 8, 28, 2, 0, 0);
  let state = startSleep(emptyState(), start);
  state = stopSleep(state, state.entries[0].id, end);
  const startDay = new Date(2026, 8, 27, 12, 0);
  const endDay = new Date(2026, 8, 28, 12, 0);
  const startRows = homeRows(state.entries, startDay, end, "pt");
  const endRows = homeRows(state.entries, endDay, end, "pt");
  assert.equal(startRows.some((row) => row.kind === "sleep"), true);
  assert.equal(endRows.some((row) => row.kind === "sleep"), true);
});

test("shiftDay crosses month boundaries in both directions", () => {
  assert.equal(shiftDay("2026-09-01", -1), "2026-08-31");
  assert.equal(shiftDay("2026-08-31", 1), "2026-09-01");
});

test("dayBounds returns today when there are no entries", () => {
  const now = new Date(2026, 8, 28, 12, 0);
  assert.deepEqual(dayBounds([], now), { first: "2026-09-28", last: "2026-09-28" });
});

test("dayBounds spans from the earliest entry to today", () => {
  const now = new Date(2026, 8, 28, 12, 0);
  const bounds = dayBounds(sampleState().entries, now);
  assert.equal(bounds.last, "2026-09-28");
  assert.equal(bounds.first, "2026-08-26");
});

test("empty selection plus toggle sleep selects only sleep", () => {
  assert.deepEqual(toggleKindFilter([], "sleep"), ["sleep"]);
});

test("sleep selection plus toggle breast adds breast in order", () => {
  assert.deepEqual(toggleKindFilter(["sleep"], "breast"), ["sleep", "breast"]);
});

test("sleep and breast selection plus toggle sleep removes sleep", () => {
  assert.deepEqual(toggleKindFilter(["sleep", "breast"], "sleep"), ["breast"]);
});

test("breast selection plus toggle breast clears the selection", () => {
  assert.deepEqual(toggleKindFilter(["breast"], "breast"), []);
});

test("kindFilterActive treats empty selection as all active", () => {
  assert.equal(kindFilterActive([], "sleep"), true);
  assert.equal(kindFilterActive(["breast"], "sleep"), false);
  assert.equal(kindFilterActive(["breast"], "breast"), true);
});

test("applyKindFilter keeps all rows when selection is empty", () => {
  const rows: HomeRow[] = [
    {
      id: "sleep-1",
      kind: "sleep",
      open: false,
      timeLabel: "10:00 - 11:00",
      valueLabel: "1h",
      nameLabel: "",
      sun: true,
      night: false,
    },
    {
      id: "medicine-1",
      kind: "medicine",
      open: false,
      timeLabel: "13:53",
      valueLabel: "2 gotas",
      nameLabel: "Vitamina D",
      sun: false,
      night: false,
    },
  ];
  assert.deepEqual(applyKindFilter(rows, []), rows);
  assert.deepEqual(applyKindFilter(rows, ["sleep"]), [rows[0]]);
});

test("filterStripDay with medicine keeps only medicine marks", () => {
  const day: StripDay = {
    key: "2026-09-28",
    weekday: "segunda",
    bars: [{ kind: "sleep", startMinute: 0, endMinute: 120, open: false, icon: false }],
    marks: [
      { kind: "breast", minute: 300, endMinute: 310 },
      { kind: "medicine", minute: 834, endMinute: null },
    ],
  };
  const filtered = filterStripDay(day, ["medicine"]);
  assert.deepEqual(filtered.bars, []);
  assert.deepEqual(filtered.marks, [{ kind: "medicine", minute: 834, endMinute: null }]);
  assert.equal(filtered.key, day.key);
  assert.equal(filtered.weekday, day.weekday);
});

test("homeRows name a custom event with its type and the day strip marks it", () => {
  const at = new Date(2026, 8, 28, 15, 10, 0);
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]?.id;
  assert.ok(typeId);
  const state = createCustomEntry(
    withType,
    { typeId, at: at.toISOString(), note: "quente" },
    at,
  );
  const row = homeRows(state.entries, at, at, "pt", state.eventTypes)[0];
  assert.equal(row.kind, "custom");
  assert.equal(row.typeId, typeId);
  assert.equal(row.nameLabel, "Banho");
  assert.equal(row.timeLabel, "15:10");
  assert.equal(row.valueLabel, "quente");
  const summary = daySummary(state.entries, at, at, "pt", state.eventTypes);
  assert.deepEqual(summary, [
    { kind: "custom", typeId, count: 1, totalLabel: "", detailLabel: "" },
  ]);
  const strip = stripDay(state.entries, at, at, "pt", state.eventTypes);
  assert.equal(strip.marks.length, 1);
  assert.equal(strip.marks[0]?.kind, "custom");
  assert.equal(strip.marks[0]?.icon, "bath");
  const hidden = filterStripDay(strip, ["sleep"]);
  assert.deepEqual(hidden.marks, []);
  const shown = filterStripDay(strip, [`custom:${typeId}`]);
  assert.equal(shown.marks.length, 1);
});

test("a timed custom event shows as in progress and then as a duration", () => {
  const start = new Date(2026, 8, 28, 15, 0, 0);
  const end = new Date(2026, 8, 28, 15, 10, 0);
  const withType = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  const typeId = withType.eventTypes[0]?.id;
  assert.ok(typeId);
  const running = startCustomTimer(withType, typeId, start);
  const openRow = homeRows(running.entries, start, start, "pt", running.eventTypes)[0];
  assert.equal(openRow.open, true);
  assert.equal(openRow.valueLabel, "Em curso");
  assert.equal(openRow.nameLabel, "Passeio");
  const entryId = running.entries[0]?.id;
  assert.ok(entryId);
  const stopped = stopCustomTimer(running, entryId, end);
  const row = homeRows(stopped.entries, end, end, "pt", stopped.eventTypes)[0];
  assert.equal(row.open, false);
  assert.equal(row.valueLabel, "10min");
  assert.equal(row.timeLabel, "15:00 - 15:10");
  const summary = daySummary(stopped.entries, end, end, "pt", stopped.eventTypes);
  assert.equal(summary[0]?.totalLabel, "10min");
  const strip = stripDay(stopped.entries, end, end, "pt", stopped.eventTypes);
  assert.equal(strip.marks[0]?.endMinute, 15 * 60 + 10);
});

test("stripDay returns an empty strip for a day with no entries", () => {
  const day = new Date(2026, 8, 20, 12, 0);
  const now = new Date(2026, 8, 28, 12, 0);
  const strip = stripDay([], day, now, "pt");
  assert.equal(strip.key, "2026-09-20");
  assert.deepEqual(strip.bars, []);
  assert.deepEqual(strip.marks, []);
});
