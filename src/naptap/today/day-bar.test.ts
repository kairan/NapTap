import assert from "node:assert/strict";
import { test } from "vitest";
import { barSpan } from "./day-bar.tsx";

test("a stretch of the day lands on the bar by its share of midnight to midnight", () => {
  assert.deepEqual(barSpan(360, 720), { left: "25%", width: "25%" });
  assert.deepEqual(barSpan(0, 1440), { left: "0%", width: "100%" });
  assert.deepEqual(barSpan(1080, 1080), { left: "75%", width: "0%" });
});

test("nothing is drawn past either midnight, or backwards", () => {
  assert.deepEqual(barSpan(-60, 360), { left: "0%", width: "25%" });
  assert.deepEqual(barSpan(1080, 1500), { left: "75%", width: "25%" });
  assert.deepEqual(barSpan(720, 360), { left: "50%", width: "0%" });
});
