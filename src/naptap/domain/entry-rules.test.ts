import assert from "node:assert/strict";
import { test } from "vitest";
import { parseProposedEntry } from "@/inbox/parse.ts";
import { emptyState, parseLog } from "@/naptap/storage/storage.ts";
import { entryProblem } from "./entry-rules.ts";
import { openBreast } from "./log/breast.ts";
import { runningTimer } from "./log/custom.ts";
import { openSleep } from "./log/sleep.ts";
import {
  continueSide,
  createCompletedBreast,
  createCompletedCustomTimer,
  createCompletedSleep,
  createInstant,
  deleteEntry,
  pauseBreast,
  resumeCustomTimer,
  resumeSleep,
  rewriteBreast,
  saveCustomTimer,
  saveTimed,
  startCustomTimer,
  startSide,
  startSleep,
  stopBreast,
  stopCustomTimer,
  stopSleep,
} from "./log/test-support.ts";
import type { BreastEntry, LogEntry, LogState, Side } from "./types.ts";

// A seeded generator, so a failure names the seed and replays.
function random(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    int: (max: number) => Math.floor(next() * max),
    pick: <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
  };
}

const SIDES: readonly Side[] = ["left", "right"];
const MINUTE = 60_000;
const START = new Date(2026, 10, 17, 6, 0).getTime();

type Step = (state: LogState, now: Date, rng: ReturnType<typeof random>) => LogState;

const iso = (ms: number) => new Date(ms).toISOString();
const anyEntry = (state: LogState, rng: ReturnType<typeof random>): LogEntry | undefined =>
  state.entries.length ? rng.pick(state.entries) : undefined;
// A typed time around now: mostly past, sometimes ahead, so the changes' own refusals are tried.
const typedMs = (now: Date, rng: ReturnType<typeof random>) => now.getTime() - rng.int(240) * MINUTE + rng.int(3) * MINUTE;

// Every change a parent's tap or save can make to a timer, with arguments a form could send.
const STEPS: Step[] = [
  (state, now) => startSleep(state, now),
  (state, now) => {
    const open = openSleep(state);
    return open ? stopSleep(state, open.id, now) : state;
  },
  (state, now, rng) => {
    const entry = anyEntry(state, rng);
    return entry?.kind === "sleep" ? resumeSleep(state, entry.id, now) : state;
  },
  (state, now, rng) => {
    const end = typedMs(now, rng);
    return createCompletedSleep(state, iso(end - rng.int(120) * MINUTE), iso(end), now);
  },
  (state, now, rng) => {
    const entry = anyEntry(state, rng);
    if (entry?.kind !== "sleep" && entry?.kind !== "breast") return state;
    const startedAt = iso(typedMs(now, rng));
    const endedAt = entry.endedAt === null ? undefined : iso(typedMs(now, rng));
    return saveTimed(state, entry.id, { note: "", startedAt, endedAt, pauseMs: rng.int(90) * MINUTE }, now);
  },
  (state, now, rng) => startSide(state, rng.pick(SIDES), now),
  (state, now, rng) => {
    const entry = anyEntry(state, rng);
    return entry?.kind === "breast" ? continueSide(state, entry.id, rng.pick(SIDES), now) : state;
  },
  (state, now) => {
    const open = openBreast(state);
    return open ? pauseBreast(state, open.id, now) : state;
  },
  (state, now) => {
    const open = openBreast(state);
    return open ? stopBreast(state, open.id, now) : state;
  },
  (state, now, rng) => {
    const times = { startedAt: iso(typedMs(now, rng) - 60 * MINUTE), leftMs: rng.int(20) * MINUTE, rightMs: rng.int(20) * MINUTE, pauseMs: rng.int(10) * MINUTE };
    return createCompletedBreast(state, { ...times, note: "", first: rng.pick(SIDES) }, now);
  },
  (state, now, rng) => {
    const entry = anyEntry(state, rng);
    if (entry?.kind !== "breast" || entry.endedAt === null) return state;
    const times = { startedAt: iso(typedMs(now, rng) - 60 * MINUTE), leftMs: rng.int(20) * MINUTE, rightMs: rng.int(20) * MINUTE, pauseMs: rng.int(10) * MINUTE };
    return rewriteBreast(state, entry.id, { ...times, note: "" }, now);
  },
  (state, now) => startCustomTimer(state, "bath", now),
  (state, now) => {
    const open = runningTimer(state, "bath");
    return open ? stopCustomTimer(state, open.id, now) : state;
  },
  (state, now, rng) => {
    const entry = anyEntry(state, rng);
    return entry?.kind === "custom" ? resumeCustomTimer(state, entry.id) : state;
  },
  (state, now, rng) => {
    const entry = anyEntry(state, rng);
    if (entry?.kind !== "custom" || entry.mode !== "timer") return state;
    const endedAt = entry.endedAt === null ? undefined : iso(typedMs(now, rng));
    return saveCustomTimer(state, entry.id, { note: "", startedAt: iso(typedMs(now, rng)), endedAt }, now);
  },
  (state, now, rng) => {
    const end = typedMs(now, rng);
    return createCompletedCustomTimer(state, { typeId: "bath", startedAt: iso(end - rng.int(60) * MINUTE), endedAt: iso(end), note: "" }, now);
  },
  (state, now, rng) => createInstant(state, { kind: "diaper", condition: "wet", at: iso(typedMs(now, rng)), note: "" }, now),
  (state, _now, rng) => {
    const entry = anyEntry(state, rng);
    return entry && rng.int(4) === 0 ? deleteEntry(state, entry.id) : state;
  },
];

// The inbox refuses a pause as its own policy (entry-rules.ts): the shapes below are the ones it
// is not asked to take.
function hasPause(entry: LogEntry): boolean {
  if (entry.kind === "sleep") return (entry.pausedMs ?? 0) > 0;
  if (entry.kind !== "breast") return false;
  const last = (entry as BreastEntry).runs.at(-1);
  if (!last) return false;
  return entry.endedAt === null ? last.endedAt !== null : last.endedAt !== entry.endedAt;
}

test("every entry the log's changes write holds the stored-entry rules, and storage and the inbox keep it", () => {
  for (let seed = 1; seed <= 150; seed += 1) {
    const rng = random(seed);
    let state: LogState = { ...emptyState(), eventTypes: [{ id: "bath", name: "Banho", icon: "bath", timed: true }] };
    let nowMs = START;
    for (let step = 0; step < 60; step += 1) {
      nowMs += (1 + rng.int(25)) * MINUTE;
      const now = new Date(nowMs);
      state = rng.pick(STEPS)(state, now, rng);
      for (const entry of state.entries) {
        const problem = entryProblem(entry);
        assert.ok(problem === null, `seed ${seed}, step ${step}: ${problem} in ${JSON.stringify(entry)}`);
      }
    }
    const stored = parseLog(JSON.parse(JSON.stringify(state)));
    assert.equal(stored?.entries.length, state.entries.length, `seed ${seed}: storage dropped an entry the app wrote`);
    for (const entry of state.entries) {
      if (hasPause(entry)) continue;
      const proposed = parseProposedEntry(JSON.parse(JSON.stringify(entry)), nowMs);
      assert.ok(proposed.ok, `seed ${seed}: the inbox refused ${JSON.stringify(entry)}: ${proposed.ok ? "" : proposed.error}`);
    }
  }
});

test("a paused feed and a finished one with a trailing pause are stored shapes", () => {
  const at = (minute: number) => new Date(2026, 10, 17, 9, minute).toISOString();
  const paused: BreastEntry = {
    id: "p",
    kind: "breast",
    startedAt: at(0),
    endedAt: null,
    runs: [{ side: "left", startedAt: at(0), endedAt: at(5) }],
    note: "",
  };
  assert.ok(entryProblem(paused) === null);
  assert.ok(entryProblem({ ...paused, endedAt: at(9) }) === null);
  assert.equal(entryProblem({ ...paused, endedAt: at(3) }), "a run ends after the session");
  assert.equal(
    entryProblem({ ...paused, endedAt: at(9), runs: [{ side: "left", startedAt: at(0), endedAt: null }] }),
    "a finished session has an open run",
  );
  assert.equal(
    entryProblem({ ...paused, runs: [{ side: "left", startedAt: at(4), endedAt: at(6) }, { side: "right", startedAt: at(5), endedAt: null }] }),
    "runs must be in order",
  );
});

test("a sleep's pause is no longer than the sleep", () => {
  const at = (minute: number) => new Date(2026, 10, 17, 9, minute).toISOString();
  const sleep: LogEntry = { id: "s", kind: "sleep", startedAt: at(0), endedAt: at(30), pausedMs: 30 * MINUTE, note: "" };
  assert.ok(entryProblem(sleep) === null);
  assert.equal(entryProblem({ ...sleep, pausedMs: 31 * MINUTE }), "pausedMs is longer than the sleep");
  assert.equal(entryProblem({ ...sleep, endedAt: at(-1) }), "endedAt is before startedAt");
});

test("storage and the inbox read entries through entryProblem, so there is one rule set", async () => {
  const { readFileSync } = await import("node:fs");
  for (const file of ["src/naptap/storage/storage.ts", "src/inbox/parse.ts"]) {
    assert.match(readFileSync(file, "utf8"), /entryProblem\(entry\)/, file);
  }
});

test("a stored note, name, title and amount are as the forms give them: storage repairs into that shape, the inbox refuses", () => {
  const at = new Date(2026, 10, 17, 9, 0).toISOString();
  const medicine: LogEntry = { id: "m", kind: "medicine", at, name: "Vit D", amount: 2, unit: "drops", note: "com leite" };
  assert.ok(entryProblem(medicine) === null);
  for (const bad of [
    { ...medicine, note: " com leite" },
    { ...medicine, note: "x".repeat(3001) },
    { ...medicine, name: "Vit D " },
    { ...medicine, name: "" },
    { ...medicine, amount: 1.005 },
    { id: "h", kind: "health", at, title: "n".repeat(81), note: "" },
    { id: "c", kind: "custom", mode: "instant", typeId: "bath", at, amount: { value: 0.001, unit: "ml" }, note: "" },
  ] satisfies LogEntry[]) {
    assert.ok(entryProblem(bad) !== null, JSON.stringify(bad));
  }
  // A name cut at eighty characters that ends on a space loads trimmed, not dropped.
  const cutOnSpace = `${"n".repeat(79)} tail`;
  const notes = `  ${"x".repeat(2999)} y`;
  const loaded = parseLog({ ...emptyState(), entries: [{ ...medicine, name: cutOnSpace, note: notes }] });
  const [entry] = loaded?.entries ?? [];
  assert.ok(entry?.kind === "medicine");
  assert.equal(entry.name, "n".repeat(79));
  assert.equal(entry.note, "x".repeat(2999));
  assert.ok(entryProblem(entry) === null);
  const proposed = parseProposedEntry({ ...medicine, note: "com leite " }, Date.parse(at));
  assert.ok(!proposed.ok && /note/.test(proposed.error));
});
