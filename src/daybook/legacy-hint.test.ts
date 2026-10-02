import assert from "node:assert/strict";
import { test } from "vitest";
import { STORAGE_KEY } from "@/lib/storage";
import { DAYBOOK_KEY, emptyState, saveDaybook } from "./storage.ts";
import {
  LEGACY_HINT_DISMISSED_KEY,
  daybookLooksUnused,
  dismissLegacyHint,
  legacyLogHasData,
  shouldShowLegacyHint,
} from "./legacy-hint.ts";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

test("daybookLooksUnused is true for an empty state", () => {
  assert.equal(daybookLooksUnused(emptyState()), true);
});

test("legacyLogHasData is false when naptap.v1 is missing", () => {
  const storage = memoryStorage();
  assert.equal(legacyLogHasData(storage), false);
});

test("legacyLogHasData is true when the legacy log has entries", () => {
  const storage = memoryStorage();
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      baby: { name: "", birthDate: null },
      entries: [
        {
          id: "e1",
          kind: "sleep",
          sleepKind: "nap",
          startedAt: "2026-01-01T10:00:00.000Z",
          endedAt: "2026-01-01T11:00:00.000Z",
          note: "",
        },
      ],
    }),
  );
  assert.equal(legacyLogHasData(storage), true);
});

test("shouldShowLegacyHint when legacy has data and daybook is unused", () => {
  const storage = memoryStorage();
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      baby: { name: "Ada", birthDate: null },
      entries: [],
    }),
  );
  assert.equal(shouldShowLegacyHint(storage), true);
});

test("shouldShowLegacyHint is false after dismiss", () => {
  const storage = memoryStorage();
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      baby: { name: "Ada", birthDate: null },
      entries: [],
    }),
  );
  dismissLegacyHint(storage);
  assert.equal(storage.getItem(LEGACY_HINT_DISMISSED_KEY), "1");
  assert.equal(shouldShowLegacyHint(storage), false);
});

test("shouldShowLegacyHint is false when daybook already has entries", () => {
  const storage = memoryStorage();
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      baby: { name: "Ada", birthDate: null },
      entries: [],
    }),
  );
  saveDaybook(
    {
      ...emptyState(),
      entries: [
        {
          id: "d1",
          kind: "diaper",
          at: "2026-01-01T10:00:00.000Z",
          condition: "wet",
          note: "",
        },
      ],
    },
    storage,
  );
  assert.ok(storage.getItem(DAYBOOK_KEY));
  assert.equal(shouldShowLegacyHint(storage), false);
});
