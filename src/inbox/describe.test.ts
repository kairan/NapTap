import assert from "node:assert/strict";
import { test } from "vitest";
import type { BreastEntry, DiaperEntry } from "@/daybook/domain/types.ts";
import { describeLabel, describeLabelOnDay, describeOutcome, skipReasonText, toastText } from "./describe.ts";
import { labelOf, type OutcomeLabel } from "./record.ts";

// Local times, so the clock the text shows is the one the test builds.
const at = (h: number, m: number, day = 24) => new Date(2026, 9, day, h, m).toISOString();
const NOW = new Date(2026, 9, 24, 15, 0);

const feed: OutcomeLabel = { kind: "breast", start: at(13, 45), end: at(14, 0), timer: true };
const nap: OutcomeLabel = { kind: "sleep", start: at(14, 0), end: null, timer: true };

test("a label names the kind and its time, with an open end as …", () => {
  assert.equal(describeLabel(feed, "pt"), "Amamentação, 13:45–14:00");
  assert.equal(describeLabel(nap, "pt"), "Sono, 14:00–…");
  assert.equal(describeLabel({ kind: "diaper", start: at(13, 30), end: null, timer: false }, "pt"), "Fralda, 13:30");
  assert.equal(describeLabel(feed, "en"), "Feed, 13:45–14:00");
  assert.equal(
    describeLabel({ kind: "medicine", name: "Paracetamol", start: at(13, 30), end: null, timer: false }, "pt"),
    "Remédio · Paracetamol, 13:30",
  );
  assert.equal(
    describeLabel({ kind: "custom", name: "Banho", start: at(13, 0), end: at(13, 20), timer: true }, "pt"),
    "Banho, 13:00–13:20",
  );
});

test("another day puts the day in front", () => {
  assert.equal(describeLabelOnDay(feed, "pt", NOW), "Amamentação, 13:45–14:00");
  const earlier = describeLabelOnDay({ ...feed, start: at(13, 45, 22), end: at(14, 0, 22) }, "pt", NOW);
  assert.ok(earlier.endsWith(" Amamentação, 13:45–14:00") && earlier.length > "Amamentação, 13:45–14:00".length);
});

test("an outcome row says what happened, to what, and why when it was left out", () => {
  const base = { id: "a", at: at(14, 0) };
  assert.equal(describeOutcome({ ...base, status: "applied", label: feed }, "pt", NOW), "Adicionada · Amamentação, 13:45–14:00");
  assert.equal(
    describeOutcome({ ...base, status: "skipped", reason: "open-breast", label: feed }, "pt", NOW),
    "Não adicionada · Amamentação, 13:45–14:00 · já há uma amamentação a decorrer",
  );
  assert.equal(describeOutcome({ ...base, status: "discarded" }, "en", NOW), "Undone");
  assert.equal(describeOutcome({ ...base, status: "expired" }, "pt", NOW), "Expirou");
});

test("every skip reason has words in both languages", () => {
  for (const reason of ["in-log", "overlap", "open-sleep", "open-breast", "open-timer", "unknown-type", "invalid"] as const) {
    assert.ok(skipReasonText(reason, "pt").length > 0);
    assert.ok(skipReasonText(reason, "en").length > 0);
    assert.notEqual(skipReasonText(reason, "pt"), skipReasonText(reason, "en"));
  }
});

const feedEntry: BreastEntry = {
  id: "b1",
  kind: "breast",
  startedAt: at(13, 45),
  endedAt: at(14, 0),
  runs: [{ side: "left", startedAt: at(13, 45), endedAt: at(14, 0) }],
  note: "",
};
const diaperEntry: DiaperEntry = { id: "d1", kind: "diaper", at: at(13, 30), condition: "wet", note: "" };
const label = (entry: Parameters<typeof labelOf>[0]) => labelOf(entry, () => undefined);

test("the toast names what landed and offers Desfazer", () => {
  const one = toastText({ applied: [{ id: "b1", batchId: "x", entry: feedEntry }], skipped: [] }, "pt", label);
  assert.deepEqual(one, { message: "Amamentação, 13:45–14:00", canUndo: true });
  const two = toastText(
    { applied: [{ id: "b1", batchId: "x", entry: feedEntry }, { id: "d1", batchId: "x", entry: diaperEntry }], skipped: [] },
    "pt",
    label,
  );
  assert.equal(two.message, "Amamentação, 13:45–14:00 · Fralda, 13:30");
  const three = toastText(
    { applied: Array.from({ length: 3 }, (_, i) => ({ id: `d${i}`, batchId: "x", entry: diaperEntry })), skipped: [] },
    "en",
    label,
  );
  assert.equal(three.message, "3 entries from the assistant added");
});

test("the toast counts what was left out next to what landed", () => {
  const result = toastText(
    {
      applied: [{ id: "b1", batchId: "x", entry: feedEntry }],
      skipped: [{ id: "d1", reason: "overlap", entry: diaperEntry }],
    },
    "pt",
    label,
  );
  assert.equal(result.message, "Amamentação, 13:45–14:00 · 1 não adicionada");
  assert.equal(result.canUndo, true);
});

test("when everything was skipped the toast says nothing was added, and why", () => {
  const one = toastText({ applied: [], skipped: [{ id: "b1", reason: "open-breast", entry: feedEntry }] }, "pt", label);
  assert.deepEqual(one, { message: "Nada foi adicionado: já há uma amamentação a decorrer", canUndo: false });
  const more = toastText(
    {
      applied: [],
      skipped: [
        { id: "b1", reason: "in-log", entry: feedEntry },
        { id: "d1", reason: "overlap", entry: diaperEntry },
      ],
    },
    "en",
    label,
  );
  assert.equal(more.message, "Nothing was added: already in the log (and 1 more)");
  assert.equal(more.canUndo, false);
});
