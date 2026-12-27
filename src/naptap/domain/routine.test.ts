import assert from "node:assert/strict";
import { test } from "vitest";
import {
  ageInMonths,
  ageLabel,
  formatRoutineMinutes,
  formatSpan,
  parseRoutine,
  referenceAge,
  resolveAge,
  ROUTINE_REFERENCE,
  routineDraft,
  routineEditProblem,
  routineFor,
  spanProblem,
  WAKE_WINDOW_PARTS,
  wakeWindowAdjusted,
} from "./routine.ts";

test("the reference covers every month from birth, in order, with no gap", () => {
  assert.equal(ROUTINE_REFERENCE[0]?.fromMonth, 0);
  for (let index = 1; index < ROUTINE_REFERENCE.length; index += 1) {
    assert.equal(ROUTINE_REFERENCE[index]?.fromMonth, ROUTINE_REFERENCE[index - 1]?.toMonth);
  }
  assert.ok(ROUTINE_REFERENCE.at(-1)?.toMonth === null);
  for (const row of ROUTINE_REFERENCE) {
    for (const span of Object.values(row.values)) {
      if (span) assert.ok(span.min <= span.max, `${row.fromMonth}: ${span.min} > ${span.max}`);
    }
  }
});

test("the sheet's figures land on the right ages", () => {
  assert.deepEqual(referenceAge(0).values.wakeWindow, { min: 30, max: 60 });
  assert.deepEqual(referenceAge(2).values.wakeWindow, { min: 75, max: 120 });
  assert.deepEqual(referenceAge(4).values.napCount, { min: 3, max: 4 });
  assert.deepEqual(referenceAge(4).values.napTotal, { min: 150, max: 270 });
  assert.deepEqual(referenceAge(5).values.nightFeedGap, { min: 540, max: 540 });
  // 11 months sits in the 9–13 row the sheet's 9–10, 10–11 and 12 months share.
  assert.equal(referenceAge(11).fromMonth, 9);
  assert.ok(referenceAge(14).values.napCount === null);
  assert.equal(referenceAge(40).fromMonth, 24);
});

test("age in months counts whole months, and needs a real past birth date", () => {
  const now = new Date(2026, 8, 28, 12);
  assert.equal(ageInMonths("2026-07-28", now), 2);
  assert.equal(ageInMonths("2026-07-29", now), 1);
  assert.equal(ageInMonths("2026-09-28", now), 0);
  assert.ok(ageInMonths(null, now) === null);
  assert.ok(ageInMonths("2026-10-01", now) === null);
  assert.ok(ageInMonths("2026-02-30", now) === null);
});

test("the parent's figures replace only the fields they changed", () => {
  const row = referenceAge(2);
  const resolved = resolveAge(row, [{ fromMonth: 2, wakeWindow: { min: 90, max: 135 } }]);
  assert.deepEqual(resolved.values.wakeWindow, { min: 90, max: 135 });
  assert.deepEqual(resolved.values.nightSleep, row.values.nightSleep);
  assert.deepEqual([...resolved.adjusted], ["wakeWindow"]);
  assert.deepEqual(WAKE_WINDOW_PARTS.map((part) => wakeWindowAdjusted(resolved, part)), [true, true]);
  // The first window alone: the others are still the reference's.
  const first = resolveAge(row, [{ fromMonth: 2, wakeWindow: { min: 60, max: 120 } }]);
  assert.deepEqual(WAKE_WINDOW_PARTS.map((part) => wakeWindowAdjusted(first, part)), [true, false]);
});

test("a stored figure equal to the reference is not marked as adjusted", () => {
  const row = referenceAge(4);
  const resolved = resolveAge(row, [{ fromMonth: 4, wakeWindow: { min: 120, max: 150 } }]);
  assert.equal(resolved.adjusted.size, 0);
  assert.deepEqual(resolved.values.wakeWindow, row.values.wakeWindow);
});

test("routineFor is null without a birth date", () => {
  assert.ok(routineFor(null, [], new Date(2026, 8, 28)) === null);
  assert.equal(routineFor("2026-07-20", [], new Date(2026, 8, 28))?.age.fromMonth, 2);
});

test("a span is refused out of order, at zero or past the wheels", () => {
  assert.equal(spanProblem("wakeWindow", { min: 90, max: 60 }), "order");
  assert.equal(spanProblem("wakeWindow", { min: 0, max: 0 }), "range");
  assert.equal(spanProblem("wakeWindow", { min: 0, max: 24 * 60 }), "range");
  assert.equal(spanProblem("napCount", { min: 2, max: 11 }), "range");
  assert.ok(spanProblem("napCount", { min: 2, max: 3 }) === null);
  assert.equal(spanProblem("wakeWindow", { min: 1.5, max: 60 }), "range");
});

test("a draft names its first span that cannot be kept, in screen order", () => {
  const row = referenceAge(4);
  const draft = routineDraft(resolveAge(row, []));
  assert.ok(routineEditProblem(row, draft) === null);
  draft.nightSleep = { min: 700, max: 600 };
  draft.napCount = { min: 5, max: 4 };
  assert.deepEqual(routineEditProblem(row, draft), { field: "napCount", kind: "order" });
});

test("a first window of zero is refused as an edit, and one already stored is kept", () => {
  const row = referenceAge(4);
  const stored = [{ fromMonth: 4, wakeWindow: { min: 0, max: 135 } }];
  assert.deepEqual(routineEditProblem(row, { wakeWindow: { min: 0, max: 135 } }), { field: "wakeWindow", kind: "range" });
  assert.ok(routineEditProblem(row, { wakeWindow: { min: 1, max: 135 } }) === null);
  assert.ok(routineEditProblem(row, { nightSleep: { min: 0, max: 600 } }) === null);
  assert.deepEqual(parseRoutine(stored), stored);
});

test("a draft leaves out the fields the age has no figure for", () => {
  const draft = routineDraft(resolveAge(referenceAge(14), []));
  assert.equal("napCount" in draft, false);
  assert.ok(draft.wakeWindow);
});

test("parseRoutine keeps known ages once and valid spans only", () => {
  const parsed = parseRoutine([
    { fromMonth: 4, wakeWindow: { min: 100, max: 140 }, napCount: { min: 4, max: 3 } },
    { fromMonth: 4, wakeWindow: { min: 1, max: 2 } },
    { fromMonth: 3.5, wakeWindow: { min: 1, max: 2 } },
    { fromMonth: 14, napCount: { min: 1, max: 1 } },
    { fromMonth: 0, nightSleep: { min: "8h", max: 600 } },
    { fromMonth: 2, totalSleep: { min: 800, max: 900 } },
    // The 1–2 months reference wake window: not a change, so the age has nothing to keep.
    { fromMonth: 1, wakeWindow: { min: 60, max: 90 } },
    "__proto__",
    null,
  ]);
  assert.deepEqual(parsed, [
    { fromMonth: 2, totalSleep: { min: 800, max: 900 } },
    { fromMonth: 4, wakeWindow: { min: 100, max: 140 } },
  ]);
  assert.deepEqual(parseRoutine(undefined), []);
  assert.deepEqual(parseRoutine({ 4: {} }), []);
});

test("figures read the way the sheet writes them", () => {
  assert.equal(formatRoutineMinutes(45), "45min");
  assert.equal(formatRoutineMinutes(60), "1h");
  assert.equal(formatRoutineMinutes(75), "1h15");
  assert.equal(formatSpan("nightSleep", { min: 630, max: 720 }), "10h30 – 12h");
  assert.equal(formatSpan("napCount", { min: 2, max: 3 }), "2 – 3");
  assert.equal(formatSpan("nightFeedGap", { min: 360, max: 360 }), "6h");
  assert.equal(formatSpan("napCount", null), "—");
});

test("age labels", () => {
  assert.equal(ageLabel(referenceAge(0), "pt"), "0–1 mês");
  assert.equal(ageLabel(referenceAge(0), "en"), "0–1 month");
  assert.equal(ageLabel(referenceAge(9), "pt"), "9–13 meses");
  assert.equal(ageLabel(referenceAge(30), "pt"), "2 anos ou mais");
  assert.equal(ageLabel(referenceAge(30), "en"), "2 years and up");
});
