import assert from "node:assert/strict";
import { test } from "vitest";
import { hasAtMostTwoDecimals, isStorableAmount } from "./amount.ts";

test("hasAtMostTwoDecimals and isStorableAmount refuse what they would have to round", () => {
  assert.ok(hasAtMostTwoDecimals(0.29));
  assert.ok(!hasAtMostTwoDecimals(1.005));
  assert.ok(isStorableAmount(0.29));
  for (const value of [1.005, 0, -1, 10_000.01, Number.NaN, "1"]) assert.ok(!isStorableAmount(value), String(value));
});
