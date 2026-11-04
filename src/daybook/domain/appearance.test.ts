import assert from "node:assert/strict";
import { test } from "vitest";
import { skyAppearance, skyPhase } from "./appearance.ts";

const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0);

test("the clock picks the sky", () => {
  assert.equal(skyPhase(at(5, 59)), "night");
  assert.equal(skyPhase(at(6)), "dawn");
  assert.equal(skyPhase(at(8, 59)), "dawn");
  assert.equal(skyPhase(at(9)), "day");
  assert.equal(skyPhase(at(16, 59)), "day");
  assert.equal(skyPhase(at(17)), "dusk");
  assert.equal(skyPhase(at(18, 40)), "dusk");
  assert.equal(skyPhase(at(21)), "night");
  assert.equal(skyPhase(at(0)), "night");
});

test("auto follows the clock", () => {
  assert.equal(skyAppearance(at(12)), "day");
  assert.equal(skyAppearance(at(3), "auto"), "night");
  assert.equal(skyAppearance(at(18, 40), "auto"), "dusk");
});

test("a chosen theme pins the sky at any hour", () => {
  assert.equal(skyAppearance(at(3), "day"), "day");
  assert.equal(skyAppearance(at(12), "dusk"), "dusk");
  assert.equal(skyAppearance(at(12), "night"), "night");
});
