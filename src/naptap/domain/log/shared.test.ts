import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { openBreast } from "./breast.ts";
import { openSleep } from "./sleep.ts";

test("openSleep and openBreast pick the latest start when a log holds several open entries", () => {
  const state = {
    ...emptyState(),
    entries: [
      { id: "s-old", kind: "sleep" as const, startedAt: new Date(2026, 8, 27, 20, 0).toISOString(), endedAt: null, note: "" },
      { id: "s-new", kind: "sleep" as const, startedAt: new Date(2026, 8, 28, 13, 0).toISOString(), endedAt: null, note: "" },
      { id: "b-old", kind: "breast" as const, startedAt: new Date(2026, 8, 28, 9, 0).toISOString(), endedAt: null, runs: [], note: "" },
      { id: "b-new", kind: "breast" as const, startedAt: new Date(2026, 8, 28, 12, 0).toISOString(), endedAt: null, runs: [], note: "" },
    ],
  };
  assert.equal(openSleep(state)?.id, "s-new");
  assert.equal(openBreast(state)?.id, "b-new");
});
