import assert from "node:assert/strict";
import { test } from "vitest";
import { copiesFor, homeIndex, loops, nearestIndex, recentredIndex, wrap } from "./wheel-loop.ts";

test("a wheel of one or two numbers does not wrap, and is drawn once", () => {
  assert.equal(loops(1), false);
  assert.equal(loops(2), false);
  assert.equal(copiesFor(2), 1);
  assert.equal(homeIndex(1, 2), 1);
  assert.equal(loops(3), true);
});

test("hours and minutes have at least 120 numbers of runway on each side of the middle copy", () => {
  for (const count of [3, 24, 60]) {
    const side = (copiesFor(count) - 1) / 2;
    assert.ok(side * count >= 120, `count ${count}`);
    assert.equal(homeIndex(0, count), side * count);
  }
});

test("wrap folds any position back to a number on the wheel", () => {
  assert.equal(wrap(60, 60), 0);
  assert.equal(wrap(-1, 60), 59);
  assert.equal(wrap(125, 24), 5);
});

test("a tap turns the wheel the short way round", () => {
  const home = homeIndex(58, 60);
  assert.equal(nearestIndex(home, 1, 60) - home, 3);
  assert.equal(nearestIndex(home, 50, 60) - home, -8);
  assert.equal(nearestIndex(home, 58, 60), home);
  const hour = homeIndex(23, 24);
  assert.equal(nearestIndex(hour, 0, 24) - hour, 1);
});

test("a wheel that stopped in another copy goes back to the same number in the middle one", () => {
  const home = homeIndex(7, 24);
  assert.equal(recentredIndex(home + 24 * 3, 24), home);
  assert.equal(recentredIndex(home - 24 * 2, 24), home);
  assert.equal(recentredIndex(home, 24), home);
});
