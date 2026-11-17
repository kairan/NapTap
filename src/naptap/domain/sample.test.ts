import assert from "node:assert/strict";
import { test } from "vitest";
import { entrySpan } from "./entry-span.ts";
import { sampleStateForNow } from "./sample.ts";

const endMs = (span: ReturnType<typeof entrySpan>) => (span.shape === "instant" ? span.atMs : span.endMs);

test("sampleStateForNow leaves out what has not started by now", () => {
  const now = new Date(2026, 10, 15, 14, 30);
  const ids = sampleStateForNow(now).entries.map((entry) => entry.id);
  assert.ok(ids.includes("sample-sleep-0847"), "the morning nap, over by 09:14");
  assert.ok(!ids.includes("sample-sleep-1448"), "the nap that starts at 14:48");
  assert.ok(!ids.includes("sample-breast-1751"), "the feed at 17:51");
  for (const entry of sampleStateForNow(now).entries) {
    const end = endMs(entrySpan(entry));
    assert.ok(end === null || end <= now.getTime(), `${entry.id} ends after now`);
  }
});

test("sampleStateForNow keeps the whole day once it is over", () => {
  const late = new Date(2026, 10, 15, 23, 0);
  const ids = sampleStateForNow(late).entries.map((entry) => entry.id);
  assert.ok(ids.includes("sample-breast-1751"));
  assert.ok(ids.includes("sample-sleep-1448"));
});

test("sampleStateForNow keeps what has started but not ended as running", () => {
  const duringNap = sampleStateForNow(new Date(2026, 10, 15, 15, 0));
  const nap = duringNap.entries.find((entry) => entry.id === "sample-sleep-1448");
  assert.ok(nap?.kind === "sleep" && nap.endedAt === null, "the 14:48 nap is still running at 15:00");

  const duringFeed = sampleStateForNow(new Date(2026, 10, 15, 17, 53));
  const feed = duringFeed.entries.find((entry) => entry.id === "sample-breast-1751");
  assert.ok(feed?.kind === "breast" && feed.endedAt === null, "the 17:51 feed is still running at 17:53");
  assert.ok(feed.runs.at(-1)?.endedAt === null, "on its side");
});
