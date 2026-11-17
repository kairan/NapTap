import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import * as eventTypeChanges from "./event-types.ts";
import { eventTypeUpdateCost } from "./event-types.ts";
import { addEventType, createCustomEntry, startCustomTimer, updateEventType } from "./test-support.ts";

const now = new Date(2026, 8, 28, 14, 30, 0);

test("addEventType stores the name and icon as given, and refuses a name it would have to trim or cut", () => {
  for (const name of [" Banho", "Banho ", "b".repeat(41)]) {
    assert.deepEqual(eventTypeChanges.addEventType(emptyState(), { name, icon: "bath" }), {
      kind: "refused",
      problem: "log.invalid",
    });
  }
  const state = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  assert.equal(state.eventTypes.length, 1);
  assert.equal(state.eventTypes[0]?.name, "Banho");
  assert.equal(state.eventTypes[0]?.icon, "bath");
  assert.equal(state.eventTypes[0]?.timed, false);
});

test("addEventType can mark a type as needing a timer", () => {
  const state = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  assert.equal(state.eventTypes[0]?.timed, true);
});

test("addEventType stores a colour, leaves white out, and refuses an unknown one", () => {
  const blue = addEventType(emptyState(), { name: "Passeio", icon: "baby", color: "blue" });
  assert.equal(blue.eventTypes[0]?.color, "blue");
  const white = addEventType(emptyState(), { name: "Passeio", icon: "baby", color: "white" });
  assert.equal("color" in (white.eventTypes[0] ?? {}), false);
  const empty = emptyState();
  const refused = addEventType(empty, {
    name: "Passeio",
    icon: "baby",
    color: "#ff0000" as unknown as "blue",
  });
  assert.equal(refused, empty);
});

test("addEventType rejects a blank name and a duplicate name", () => {
  const named = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  assert.equal(addEventType(emptyState(), { name: "   ", icon: "bath" }).eventTypes.length, 0);
  assert.equal(addEventType(named, { name: "banho", icon: "star" }), named);
});

test("updateEventType changes every field and keeps the id", () => {
  const state = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const id = state.eventTypes[0]!.id;
  const next = updateEventType(state, id, {
    name: "Passeio",
    icon: "walk",
    color: "blue",
    amount: true,
    timed: true,
  });
  assert.deepEqual(next.eventTypes, [
    { id, name: "Passeio", icon: "walk", color: "blue", amount: true, timed: true },
  ]);
  const white = updateEventType(next, id, { name: "Passeio", icon: "walk", color: "white" });
  assert.deepEqual(white.eventTypes, [{ id, name: "Passeio", icon: "walk", timed: false }]);
});

test("updateEventType refuses a name another type has, keeps its own, and returns state unchanged when nothing changes", () => {
  const state = addEventType(addEventType(emptyState(), { name: "Banho", icon: "bath" }), {
    name: "Passeio",
    icon: "walk",
  });
  const [bath] = state.eventTypes;
  assert.equal(updateEventType(state, bath!.id, { name: "passeio", icon: "bath" }), state);
  assert.equal(updateEventType(state, bath!.id, { name: "Banho", icon: "bath" }), state);
  assert.equal(updateEventType(state, bath!.id, { name: " ", icon: "bath" }), state);
  assert.equal(updateEventType(state, "missing", { name: "X", icon: "bath" }), state);
  const renamed = updateEventType(state, bath!.id, { name: "banho", icon: "bath" });
  assert.equal(renamed.eventTypes[0]?.name, "banho");
});

test("updateEventType keeps each entry's shape when the timer flips, and drops amounts only with Montante", () => {
  const at = "2026-09-28T11:00:00.000Z";
  const typed = addEventType(emptyState(), { name: "Biberão", icon: "bottle", amount: true });
  const id = typed.eventTypes[0]!.id;
  const logged = createCustomEntry(
    typed,
    { typeId: id, at, amount: { value: 120, unit: "ml" }, note: "n" },
    now,
  );
  const input = { name: "Biberão", icon: "bottle" as const, amount: true, timed: true };
  assert.equal(eventTypeUpdateCost(logged, id, input), 0);
  const timed = updateEventType(logged, id, input);
  assert.equal(timed.eventTypes[0]?.timed, true);
  assert.equal(timed.entries, logged.entries);
  const back = updateEventType(timed, id, { ...input, timed: false });
  assert.deepEqual(back.entries, logged.entries);
  assert.equal(eventTypeUpdateCost(logged, id, { ...input, amount: false }), 1);
  const plain = updateEventType(logged, id, { ...input, timed: false, amount: false });
  const [instant] = plain.entries;
  assert.ok(instant?.kind === "custom" && instant.mode === "instant");
  assert.equal(instant.at, at);
  assert.equal(instant.note, "n");
  assert.equal("amount" in instant, false);
});

test("updateEventType will not turn the timer off while one of the type runs", () => {
  const typed = addEventType(emptyState(), { name: "Passeio", icon: "walk", timed: true });
  const id = typed.eventTypes[0]!.id;
  const running = startCustomTimer(typed, id, now);
  assert.notEqual(running, typed);
  assert.equal(updateEventType(running, id, { name: "Passeio", icon: "walk", timed: false }), running);
  const renamed = updateEventType(running, id, { name: "Volta", icon: "walk", timed: true });
  assert.equal(renamed.eventTypes[0]?.name, "Volta");
});
