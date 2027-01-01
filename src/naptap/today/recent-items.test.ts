import assert from "node:assert/strict";
import { test } from "vitest";
import { dayJournal } from "@/naptap/domain/journal-layout.ts";
import { homeRows } from "@/naptap/domain/view.ts";
import { t } from "@/naptap/i18n.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { recentItems } from "./recent-items.ts";
import { addEventType, createInstant, pauseBreast, startCustomTimer, startSide, startSleep } from "@/naptap/domain/log/test-support.ts";

const now = new Date(2026, 8, 28, 15, 0, 0);
const today = new Date(2026, 8, 28);

function items(state: ReturnType<typeof emptyState>) {
  const journal = dayJournal(state.entries, today, now);
  const values = homeRows(state.entries, today, now, "pt", state.eventTypes).map((row) => [row.id, row.valueLabel] as const);
  return recentItems(state, journal, today, now, "pt", new Map(values));
}

test("a running sleep is listed with the action that wakes it", () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 14, 0, 0));
  const [sleep] = items(state);
  assert.equal(sleep?.kind, "sleep");
  // Unmarked and started at 14:00, it is titled a nap by its hour, and it runs.
  assert.deepEqual(sleep?.glyph, { kind: "sleep", sleep: { kind: "nap", running: true } });
  assert.deepEqual(sleep?.sleep, { kind: "nap", running: true });
  assert.deepEqual(sleep?.stop, {
    action: { type: "stop-sleep" },
    label: t("pt", "action.woke"),
    orb: "sleep",
    running: true,
  });
});

test("rows run newest first, and a custom row carries its type's icon and colour", () => {
  let state = addEventType(emptyState(), { name: "Passeio", icon: "walk", timed: true, color: "blue" });
  const typeId = state.eventTypes[0]!.id;
  state = createInstant(
    state,
    { kind: "diaper", condition: "wet", at: new Date(2026, 8, 28, 9, 0, 0).toISOString(), note: "" },
    now,
  );
  state = startCustomTimer(state, typeId, new Date(2026, 8, 28, 13, 0, 0));
  const rows = items(state);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((row) => row.kind), ["custom", "diaper"]);
  const [custom, diaper] = rows;
  assert.deepEqual(custom?.glyph, { kind: "custom", icon: "walk" });
  assert.match(custom?.color ?? "", /^ naptap-color-/);
  assert.deepEqual(custom?.stop, {
    action: { type: "stop-custom", typeId },
    label: t("pt", "timer.stop"),
    orb: `custom:${typeId}`,
    running: true,
  });
  assert.deepEqual(diaper?.glyph, { kind: "diaper" });
  assert.equal(diaper?.condition, "wet");
  assert.ok(custom?.condition === null);
  assert.equal(diaper?.color, "");
  assert.ok(diaper?.stop === null);
});

test("a paused feed can still be ended, but nothing in it runs", () => {
  let state = startSide(emptyState(), "left", new Date(2026, 8, 28, 14, 30, 0));
  assert.equal(items(state)[0]?.stop?.running, true);
  state = pauseBreast(state, state.entries[0]!.id, new Date(2026, 8, 28, 14, 40, 0));
  assert.deepEqual(items(state)[0]?.stop?.action, { type: "end-feed" });
  assert.equal(items(state)[0]?.stop?.running, false);
});

test("a finished row says how long it lasted beside its times, a running one counts at the row's end", () => {
  const at = (hour: number, minute = 0, second = 0) => new Date(2026, 8, 28, hour, minute, second).toISOString();
  const state: ReturnType<typeof emptyState> = {
    ...emptyState(),
    eventTypes: [{ id: "bath", name: "Banho", icon: "bath", timed: true }],
    entries: [
      { id: "bath", kind: "custom", mode: "timer", typeId: "bath", startedAt: at(12), endedAt: at(12, 15), note: "" },
      { id: "diaper", kind: "diaper", at: at(11), condition: "wet", note: "" },
      { id: "morning", kind: "sleep", startedAt: at(9), endedAt: at(9, 26, 29), sleepKind: "nap", note: "" },
      { id: "night", kind: "sleep", startedAt: new Date(2026, 8, 27, 18, 35).toISOString(), endedAt: at(6, 12), sleepKind: "night", note: "" },
      {
        id: "feed",
        kind: "breast",
        startedAt: at(13, 3),
        endedAt: at(13, 10),
        runs: [{ side: "right", startedAt: at(13, 3), endedAt: at(13, 4, 32) }],
        note: "",
      },
      { id: "nap", kind: "sleep", startedAt: at(14), endedAt: null, sleepKind: "nap", note: "" },
    ],
  };
  assert.deepEqual(
    items(state).map(({ title, when, length, value }) => ({ title, when, length, value })),
    [
      { title: "A dormir", when: "14:00 – Em curso", length: "", value: "1h" },
      { title: "Amamentação · D", when: "13:03 – 13:10", length: "1min 32 s", value: "" },
      { title: "Banho", when: "12:00 – 12:15", length: "15min", value: "" },
      { title: "Fralda", when: "11:00", length: "", value: "Molhada" },
      { title: "Soneca", when: "09:00 – 09:26", length: "26min 29 s", value: "" },
      { title: "Sono", when: "18:35 – 06:12", length: "11h 37min", value: "" },
    ],
  );
});

test("a short sleep over midnight keeps its seconds, as one inside the day does", () => {
  const state: ReturnType<typeof emptyState> = {
    ...emptyState(),
    entries: [
      {
        id: "s",
        kind: "sleep",
        startedAt: new Date(2026, 8, 27, 23, 45).toISOString(),
        endedAt: new Date(2026, 8, 28, 0, 15, 30).toISOString(),
        note: "",
      },
    ],
  };
  assert.equal(items(state)[0]?.length, "30min 30 s");
});

test("a row carries its entry's note as typed, and an instant's note is not its value too", () => {
  const at = (hour: number) => new Date(2026, 8, 28, hour).toISOString();
  const note = "ao colo\nA\nB\nC";
  const state: ReturnType<typeof emptyState> = {
    ...emptyState(),
    eventTypes: [{ id: "walk", name: "Passeio", icon: "walk", timed: false }],
    entries: [
      { id: "walk", kind: "custom", mode: "instant", typeId: "walk", at: at(12), note },
      { id: "diaper", kind: "diaper", at: at(11), condition: "wet", note },
      { id: "nap", kind: "sleep", startedAt: at(9), endedAt: at(10), sleepKind: "nap", note },
      { id: "plain", kind: "sleep", startedAt: at(7), endedAt: at(8), sleepKind: "nap", note: "" },
    ],
  };
  assert.deepEqual(
    items(state).map(({ id, value, note: shown }) => ({ id, value, shown })),
    [
      { id: "walk", value: "", shown: note },
      { id: "diaper", value: "Molhada", shown: note },
      { id: "nap", value: "", shown: note },
      { id: "plain", value: "", shown: "" },
    ],
  );
});
