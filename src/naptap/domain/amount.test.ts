import assert from "node:assert/strict";
import { test } from "vitest";
import { hasAtMostTwoDecimals, isStorableAmount, parseAmount } from "./amount.ts";

test("parseAmount reads a dot or a comma", () => {
  assert.equal(parseAmount("0.5"), 0.5);
  assert.equal(parseAmount("0,5"), 0.5);
  assert.equal(parseAmount("  2 "), 2);
  assert.equal(parseAmount("10000"), 10_000);
  assert.equal(parseAmount("1.25"), 1.25);
});

test("parseAmount refuses what the store cannot hold, without rounding", () => {
  for (const raw of ["", " ", "0", "0.00", "10000.01", "1.005", "-1", "1e3", "abc", "1.", ".5", "1,2,3"]) {
    assert.ok(parseAmount(raw) === null, raw);
  }
  assert.ok(parseAmount("9".repeat(400)) === null);
});

test("hasAtMostTwoDecimals and isStorableAmount agree with parseAmount on what is storable", () => {
  assert.ok(hasAtMostTwoDecimals(0.29));
  assert.ok(!hasAtMostTwoDecimals(1.005));
  assert.ok(isStorableAmount(parseAmount("0.29")));
});
