import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { GET } from "@/app/version/route.ts";
import { RUNNING_VERSION, fetchLiveVersion, isOtherVersion, nothingToLose, type OnScreen } from "./version.ts";

afterEach(() => vi.unstubAllGlobals());

const resting: OnScreen = {
  tab: "today",
  pastDay: false,
  formOpen: false,
  simulating: false,
  saveError: false,
  recovered: false,
  assistantNotice: false,
};

test("the route answers the version the app was built with", async () => {
  assert.equal(await GET().text(), RUNNING_VERSION);
});

test("another version is a new one, a rollback included; an unread one is not", () => {
  assert.equal(isOtherVersion("b", "c"), true);
  assert.equal(isOtherVersion("b", "a"), true);
  assert.equal(isOtherVersion("b", "b"), false);
  assert.equal(isOtherVersion("b", null), false);
});

test("a failed, refused or empty answer is no version", async () => {
  for (const answer of [
    () => Promise.reject(new TypeError("offline")),
    () => Promise.resolve(new Response("no", { status: 500 })),
    () => Promise.resolve(new Response(" \n")),
  ]) {
    vi.stubGlobal("fetch", answer);
    assert.ok((await fetchLiveVersion()) === null);
  }
});

test("Hoje and Dia can start again; Rotina and Conta cannot", () => {
  assert.equal(nothingToLose(resting), true);
  assert.equal(nothingToLose({ ...resting, tab: "day" }), true);
  assert.equal(nothingToLose({ ...resting, tab: "routine" }), false);
  assert.equal(nothingToLose({ ...resting, tab: "account" }), false);
});

test("anything a reload would lose keeps the app as it is", () => {
  for (const key of ["pastDay", "formOpen", "simulating", "saveError", "recovered", "assistantNotice"] as const) {
    assert.equal(nothingToLose({ ...resting, [key]: true }), false, key);
  }
});
