import assert from "node:assert/strict";
import { test } from "vitest";
import { entrySpan } from "./entry-span.ts";
import { sampleStateForNow } from "./sample.ts";

const endMs = (span: ReturnType<typeof entrySpan>) => (span.shape === "instant" ? span.atMs : span.endMs);

test("sampleStateForNow leaves out what has not happened by now", () => {
  const now = new Date(2026, 10, 15, 14, 30);
  const ids = sampleStateForNow(now).entries.map((entry) => entry.id);
  assert.ok(ids.includes("sample-sleep-0847"), "the morning nap, over by 09:14");
  assert.ok(!ids.includes("sample-sleep-1448"), "the nap that starts at 14:48");
  assert.ok(!ids.includes("sample-breast-1751"), "the feed at 17:51");
  for (const entry of sampleStateForNow(now).entries) {
    const end = endMs(entrySpan(entry));
    assert.ok(end !== null && end <= now.getTime(), `${entry.id} ends after now`);
  }
});

test("sampleStateForNow keeps the whole day once it is over", () => {
  const late = new Date(2026, 10, 15, 23, 0);
  const ids = sampleStateForNow(late).entries.map((entry) => entry.id);
  assert.ok(ids.includes("sample-breast-1751"));
  assert.ok(ids.includes("sample-sleep-1448"));
});
