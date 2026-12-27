import assert from "node:assert/strict";
import { test } from "vitest";
import { barSpan } from "./day-bar.tsx";

test("a stretch of the day lands on the bar by its share of midnight to midnight", () => {
  assert.deepEqual(barSpan(360, 720), { right: "50%", width: "25%" });
  assert.deepEqual(barSpan(0, 1440), { right: "0%", width: "100%" });
  assert.deepEqual(barSpan(1080, 1080), { right: "25%", width: "0%" });
});

test("nothing is drawn past either midnight, or backwards", () => {
  assert.deepEqual(barSpan(-60, 360), { right: "75%", width: "25%" });
  assert.deepEqual(barSpan(1080, 1500), { right: "0%", width: "25%" });
  assert.deepEqual(barSpan(720, 360), { right: "50%", width: "0%" });
});
