import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { GET } from "@/app/version/route.ts";
import { failedWith, idle, loading, ok } from "@/naptap/domain/remote.ts";
import {
  RUNNING_VERSION,
  fetchLiveVersion,
  holdsAbove,
  isOtherVersion,
  nothingToLose,
  type HeldAbove,
  type OnScreen,
} from "./version.ts";

afterEach(() => vi.unstubAllGlobals());

test("the app reads the version the route answers", async () => {
  vi.stubGlobal("fetch", async () => GET());
  assert.equal(await fetchLiveVersion(), RUNNING_VERSION);
});

test("the question skips every cache, follows no redirect and gives up in time", async () => {
  const asked = vi.fn(async () => GET());
  vi.stubGlobal("fetch", asked);
  const timeout = vi.spyOn(AbortSignal, "timeout");
  await fetchLiveVersion();
  const [url, init] = asked.mock.calls[0] as unknown as [string, RequestInit];
  assert.equal(url, "/version");
  assert.equal(init.cache, "no-store");
  assert.equal(init.redirect, "error");
  assert.deepEqual(timeout.mock.calls, [[5_000]]);
  assert.equal(init.signal, timeout.mock.results[0].value);
  timeout.mockRestore();
});

test("another version is a new one, a rollback included; an unread one is not", () => {
  assert.equal(isOtherVersion("b", "c"), true);
  assert.equal(isOtherVersion("b", "a"), true);
  assert.equal(isOtherVersion("b", "b"), false);
  assert.equal(isOtherVersion("b", null), false);
});

test("a failed or refused answer, or a page that is not /version, is no version", async () => {
  for (const answer of [
    () => Promise.reject(new TypeError("offline")),
    () => Promise.resolve(Response.json({ version: "new" }, { status: 500 })),
    () => Promise.resolve(new Response("<html>Sign in to the Wi-Fi</html>")),
    () => Promise.resolve(Response.json({ version: "" })),
    () => Promise.resolve(Response.json({ version: 3 })),
    () => Promise.resolve(Response.json(null)),
    () => Promise.resolve(Response.json("new")),
  ]) {
    vi.stubGlobal("fetch", answer);
    assert.ok((await fetchLiveVersion()) === null);
  }
});

const TODAY = "2026-09-28";
const PAST = "2026-09-27";
const resting: OnScreen = {
  tab: "today",
  today: TODAY,
  dayView: "day",
  dayPicked: { day: null, week: null },
  dayTried: null,
  formOpen: false,
  saveError: false,
  recovered: false,
  heldAbove: false,
};

test("Hoje and Dia can start again; Rotina and Conta cannot", () => {
  assert.equal(nothingToLose(resting), true);
  assert.equal(nothingToLose({ ...resting, tab: "day" }), true);
  assert.equal(nothingToLose({ ...resting, tab: "routine" }), false);
  assert.equal(nothingToLose({ ...resting, tab: "account" }), false);
});

test("anything a reload would lose keeps the app as it is", () => {
  for (const key of ["formOpen", "saveError", "recovered", "heldAbove"] as const) {
    assert.equal(nothingToLose({ ...resting, [key]: true }), false, key);
  }
});

test("a past day being read on Dia or on its week list stays; today picked by hand does not hold it", () => {
  const day: OnScreen = { ...resting, tab: "day" };
  const week: OnScreen = { ...day, dayView: "week" };
  assert.equal(nothingToLose({ ...day, dayPicked: { day: PAST, week: null } }), false);
  assert.equal(nothingToLose({ ...week, dayPicked: { day: null, week: PAST } }), false);
  assert.equal(nothingToLose({ ...day, dayPicked: { day: TODAY, week: null } }), true);
});

test("a past day left on a view that is not open does not hold it: nobody is reading it", () => {
  const day: OnScreen = { ...resting, tab: "day" };
  assert.equal(nothingToLose({ ...day, dayPicked: { day: null, week: PAST } }), true);
  assert.equal(nothingToLose({ ...day, dayView: "week", dayPicked: { day: PAST, week: null } }), true);
  assert.equal(nothingToLose({ ...resting, dayView: "week", dayPicked: { day: null, week: PAST } }), true);
});

test("a day being tried stays; one left from yesterday is already dropped", () => {
  assert.equal(nothingToLose({ ...resting, dayTried: TODAY }), false);
  assert.equal(nothingToLose({ ...resting, dayTried: PAST }), true);
});

const quiet = {
  assistant: { landing: null, revealedKey: null, keyCall: idle },
  cloud: { answer: idle, copyMoved: false, signIn: { busy: false, emailError: null, codeError: null } },
  reminders: { busy: false, failed: false },
} satisfies HeldAbove;
const noRetry = () => {};

test("nothing is held with the features off, or on and quiet", () => {
  assert.equal(holdsAbove({ assistant: null, cloud: null, reminders: null }), false);
  assert.equal(holdsAbove(quiet), false);
  assert.equal(holdsAbove({ ...quiet, assistant: { ...quiet.assistant, keyCall: ok("make") } }), false);
  assert.equal(holdsAbove({ ...quiet, cloud: { ...quiet.cloud, answer: ok("restore") } }), false);
});

test("the key shown once, a call still out and an unread failure are held, whatever the tab", () => {
  const { assistant, cloud, reminders } = quiet;
  const held: Record<string, HeldAbove> = {
    key: { ...quiet, assistant: { ...assistant, revealedKey: "k" } },
    landing: { ...quiet, assistant: { ...assistant, landing: { id: 1, applied: [], skipped: [] } } },
    "key call out": { ...quiet, assistant: { ...assistant, keyCall: loading } },
    "key call failed": { ...quiet, assistant: { ...assistant, keyCall: failedWith(null, noRetry) } },
    "answer out": { ...quiet, cloud: { ...cloud, answer: loading } },
    "answer failed": { ...quiet, cloud: { ...cloud, answer: failedWith("delete", noRetry) } },
    "copy moved": { ...quiet, cloud: { ...cloud, copyMoved: true } },
    "sign-in out": { ...quiet, cloud: { ...cloud, signIn: { ...cloud.signIn, busy: true } } },
    "email refused": { ...quiet, cloud: { ...cloud, signIn: { ...cloud.signIn, emailError: "unavailable" } } },
    "code refused": { ...quiet, cloud: { ...cloud, signIn: { ...cloud.signIn, codeError: "locked" } } },
    "reminders turning": { ...quiet, reminders: { ...reminders, busy: true } },
    "reminders failed": { ...quiet, reminders: { ...reminders, failed: true } },
  };
  for (const [name, state] of Object.entries(held)) assert.equal(holdsAbove(state), true, name);
});
