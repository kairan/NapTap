import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { setLocale } from "./test-support.ts";

test("setLocale stores English", () => {
  const state = setLocale(emptyState(), "en");
  assert.equal(state.locale, "en");
});

test("setLocale stores Portuguese", () => {
  const state = setLocale({ ...emptyState(), locale: "en" }, "pt");
  assert.equal(state.locale, "pt");
});
