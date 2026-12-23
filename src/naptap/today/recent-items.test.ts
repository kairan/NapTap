import assert from "node:assert/strict";
import { test } from "vitest";
import { dayJournal } from "@/naptap/domain/journal-layout.ts";
import { t } from "@/naptap/i18n.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { recentItems } from "./recent-items.ts";
import { addEventType, createInstant, pauseBreast, startCustomTimer, startSide, startSleep } from "@/naptap/domain/log/test-support.ts";

const now = new Date(2026, 8, 28, 15, 0, 0);
const today = new Date(2026, 8, 28);

function items(state: ReturnType<typeof emptyState>) {
  const journal = dayJournal(state.entries, today, now);
  return recentItems(state, journal, today, now, "pt", new Map());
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
