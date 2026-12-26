import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { LogEntry, LogState } from "@/naptap/domain/types.ts";
import { stateAfter } from "@/naptap/domain/change.ts";
import { applyProposedEntry as applyChange, decideProposed } from "./apply.ts";

// The log after the recipe: the same log when the row waits or is skipped.
const applyProposedEntry = (log: LogState, proposed: unknown, now: Date) =>
  stateAfter(log, applyChange(log, proposed, now));

// 24 Oct 2026, 15:00 in Lisbon.
const NOW = new Date("2026-10-24T14:00:00.000Z");
const nowMs = NOW.getTime();

const logOf = (...entries: LogEntry[]): LogState => ({
  ...emptyState(),
  eventTypes: [
    { id: "bottle", name: "Biberão", icon: "bottle", timed: false },
    { id: "bath", name: "Banho", icon: "bath", timed: true },
  ],
  entries,
});

const feed = (id: string, start: string, end: string | null): LogEntry => ({
  id,
  kind: "breast",
  startedAt: start,
  endedAt: end,
  runs: [{ side: "left", startedAt: start, endedAt: end }],
  note: "",
});
const sleep = (id: string, start: string, end: string | null): LogEntry => ({
  id,
  kind: "sleep",
  startedAt: start,
  endedAt: end,
  note: "",
});
const diaper = (id: string, at: string, condition: "wet" | "dirty" | "both" = "wet"): LogEntry => ({
  id,
  kind: "diaper",
  at,
  condition,
  note: "",
});
const dose = (id: string, at: string, name = "Paracetamol"): LogEntry => ({
  id,
  kind: "medicine",
  at,
  name,
  amount: 2,
  unit: "ml",
  note: "",
});

const kind = (state: LogState, entry: LogEntry) => decideProposed(state, entry, nowMs);

describe("the log already has the id", () => {
  test("skip, whatever else it holds", () => {
    const entry = diaper("d1", "2026-10-24T13:00:00.000Z");
    const result = kind(logOf(diaper("d1", "2026-10-24T09:00:00.000Z", "dirty")), entry);
    assert.deepEqual(result, { kind: "skip", reason: "in-log" });
  });
});

describe("timers", () => {
  test("a finished feed lands on an empty log, with the proposed id", () => {
    const entry = feed("b1", "2026-10-24T13:45:00.000Z", "2026-10-24T14:00:00.000Z");
    const next = applyProposedEntry(logOf(), entry, NOW);
    assert.deepEqual(next.entries, [entry]);
  });

  test("an overlap with a finished one of the same kind is skipped; touching is not an overlap", () => {
    const log = logOf(sleep("s0", "2026-10-24T12:00:00.000Z", "2026-10-24T13:00:00.000Z"));
    assert.deepEqual(kind(log, sleep("s1", "2026-10-24T12:30:00.000Z", "2026-10-24T13:30:00.000Z")), {
      kind: "skip",
      reason: "overlap",
    });
    assert.deepEqual(kind(log, sleep("s2", "2026-10-24T11:00:00.000Z", "2026-10-24T13:30:00.000Z")), {
      kind: "skip",
      reason: "overlap",
    });
    assert.equal(kind(log, sleep("s3", "2026-10-24T13:00:00.000Z", "2026-10-24T13:30:00.000Z")).kind, "apply");
    assert.equal(kind(log, sleep("s4", "2026-10-24T11:00:00.000Z", "2026-10-24T12:00:00.000Z")).kind, "apply");
  });

  test("a different kind never overlaps: a feed during a sleep lands", () => {
    const log = logOf(sleep("s0", "2026-10-24T13:00:00.000Z", "2026-10-24T14:00:00.000Z"));
    assert.equal(kind(log, feed("b1", "2026-10-24T13:30:00.000Z", "2026-10-24T13:45:00.000Z")).kind, "apply");
  });

  test("an open sleep proposed while one is open is skipped, and the open one is not closed", () => {
    const log = logOf(sleep("s0", "2026-10-24T12:00:00.000Z", null));
    const result = kind(log, sleep("s1", "2026-10-24T13:00:00.000Z", null));
    assert.deepEqual(result, { kind: "skip", reason: "open-sleep" });
    assert.equal(applyProposedEntry(log, sleep("s1", "2026-10-24T13:00:00.000Z", null), NOW), log);
  });

  test("a finished feed that ends now, against a feed left running, is skipped", () => {
    const log = logOf(feed("b0", "2026-10-24T13:00:00.000Z", null));
    const proposed = feed("b1", "2026-10-24T13:45:00.000Z", "2026-10-24T14:00:00.000Z");
    assert.deepEqual(kind(log, proposed), { kind: "skip", reason: "open-breast" });
    assert.equal(applyProposedEntry(log, proposed, NOW).entries.length, 1);
  });

  test("a finished sleep against an open sleep is skipped, even if it ended before the open one began", () => {
    const log = logOf(sleep("s0", "2026-10-24T13:30:00.000Z", null));
    const result = kind(log, sleep("s1", "2026-10-24T10:00:00.000Z", "2026-10-24T11:00:00.000Z"));
    assert.deepEqual(result, { kind: "skip", reason: "open-sleep" });
  });

  test("an open sleep that begins inside a finished one is an overlap", () => {
    const log = logOf(sleep("s0", "2026-10-24T13:00:00.000Z", "2026-10-24T14:30:00.000Z"));
    assert.deepEqual(kind(log, sleep("s1", "2026-10-24T13:30:00.000Z", null)), {
      kind: "skip",
      reason: "overlap",
    });
    assert.equal(kind(log, sleep("s2", "2026-10-24T14:30:00.000Z", null)).kind, "wait");
  });

  test("a timed custom entry competes only with its own type", () => {
    const timer = (id: string, typeId: string, start: string, end: string | null): LogEntry => ({
      id,
      kind: "custom",
      mode: "timer",
      typeId,
      startedAt: start,
      endedAt: end,
      note: "",
    });
    const log = logOf(timer("c0", "bath", "2026-10-24T12:00:00.000Z", null));
    assert.deepEqual(kind(log, timer("c1", "bath", "2026-10-24T13:00:00.000Z", "2026-10-24T13:20:00.000Z")), {
      kind: "skip",
      reason: "open-timer",
    });
    assert.equal(kind(logOf(sleep("s", "2026-10-24T12:00:00.000Z", null)), timer("c2", "bath", "2026-10-24T13:00:00.000Z", null)).kind, "apply");
  });
});

describe("instants", () => {
  test("the same kind within two minutes with the same field is a duplicate", () => {
    const log = logOf(diaper("d0", "2026-10-24T13:00:00.000Z", "wet"));
    assert.deepEqual(kind(log, diaper("d1", "2026-10-24T13:02:00.000Z", "wet")), { kind: "skip", reason: "overlap" });
    assert.deepEqual(kind(log, diaper("d1", "2026-10-24T12:58:00.000Z", "wet")), { kind: "skip", reason: "overlap" });
    assert.equal(kind(log, diaper("d1", "2026-10-24T13:02:01.000Z", "wet")).kind, "apply");
  });

  test("a different condition, dose name, or kind is not a duplicate", () => {
    const log = logOf(diaper("d0", "2026-10-24T13:00:00.000Z", "wet"), dose("m0", "2026-10-24T13:00:00.000Z"));
    assert.equal(kind(log, diaper("d1", "2026-10-24T13:01:00.000Z", "dirty")).kind, "apply");
    assert.equal(kind(log, dose("m1", "2026-10-24T13:01:00.000Z", "Ibuprofeno")).kind, "apply");
    assert.deepEqual(kind(log, dose("m2", "2026-10-24T13:01:00.000Z", "paracetamol ")), {
      kind: "skip",
      reason: "overlap",
    });
  });

  test("a health title and a custom instant type tell instants apart too", () => {
    const health = (id: string, title: string): LogEntry => ({
      id,
      kind: "health",
      at: "2026-10-24T13:00:00.000Z",
      title,
      note: "",
    });
    const bottle = (id: string): LogEntry => ({
      id,
      kind: "custom",
      mode: "instant",
      typeId: "bottle",
      at: "2026-10-24T13:00:00.000Z",
      note: "",
    });
    const log = logOf(health("h0", "Febre"), bottle("c0"));
    assert.equal(kind(log, health("h1", "Tosse")).kind, "apply");
    assert.equal(kind(log, health("h2", "Febre")).kind, "skip");
    assert.equal(kind(log, bottle("c1")).kind, "skip");
  });
});

describe("custom types", () => {
  test("a type the phone does not have is skipped; so is one of the other mode", () => {
    const missing: LogEntry = { id: "c1", kind: "custom", mode: "instant", typeId: "nope", at: "2026-10-24T13:00:00.000Z", note: "" };
    assert.deepEqual(kind(logOf(), missing), { kind: "skip", reason: "unknown-type" });
    const wrongMode: LogEntry = { id: "c2", kind: "custom", mode: "timer", typeId: "bottle", startedAt: "2026-10-24T13:00:00.000Z", endedAt: null, note: "" };
    assert.deepEqual(kind(logOf(), wrongMode), { kind: "skip", reason: "unknown-type" });
    const fits: LogEntry = { ...missing, typeId: "bottle" };
    assert.equal(kind(logOf(), fits).kind, "apply");
  });

  test("a sleep lands as a nap or the night by the day it joins, not by its hour", () => {
    // Six months old, up at 8:00 with two naps logged: at 19:00 the third is still due.
    const local = (hour: number, minute: number, day = 24) => new Date(2026, 9, day, hour, minute).toISOString();
    const log: LogState = {
      ...logOf(
        sleep("night", local(20, 30, 23), local(8, 0)),
        sleep("n1", local(10, 30), local(11, 30)),
        sleep("n2", local(15, 40), local(16, 40)),
      ),
      baby: { name: "Isaac", birthDate: "2026-04-10" },
    };
    const landed = applyProposedEntry(log, sleep("s1", local(19, 0), local(19, 30)), new Date(2026, 9, 24, 20, 0));
    const entry = landed.entries.find((item) => item.id === "s1");
    assert.ok(entry?.kind === "sleep");
    assert.equal(entry.sleepKind, "nap");
  });

  test("no event type is created", () => {
    const missing: LogEntry = { id: "c1", kind: "custom", mode: "instant", typeId: "nope", at: "2026-10-24T13:00:00.000Z", note: "" };
    const log = logOf();
    assert.equal(applyProposedEntry(log, missing, NOW), log);
  });
});

describe("clock skew", () => {
  test("an end 2 minutes ahead of the phone is applied as written", () => {
    const entry = feed("b1", "2026-10-24T13:47:00.000Z", "2026-10-24T14:02:00.000Z");
    const next = applyProposedEntry(logOf(), entry, NOW);
    assert.deepEqual(next.entries, [entry]);
  });

  test("an end 20 minutes ahead stays pending: not applied, not skipped", () => {
    const entry = feed("b1", "2026-10-24T13:50:00.000Z", "2026-10-24T14:20:00.000Z");
    assert.deepEqual(kind(logOf(), entry), { kind: "wait" });
    const log = logOf();
    assert.equal(applyProposedEntry(log, entry, NOW), log);
  });

  test("a dose at is not clamped to now", () => {
    const next = applyProposedEntry(logOf(), dose("m1", "2026-10-24T14:04:00.000Z"), NOW);
    assert.equal(next.entries[0].kind === "medicine" && next.entries[0].at, "2026-10-24T14:04:00.000Z");
  });

  test("with the clock caught up, a waiting item applies", () => {
    const entry = diaper("d1", "2026-10-24T14:20:00.000Z");
    assert.equal(decideProposed(logOf(), entry, nowMs).kind, "wait");
    assert.equal(decideProposed(logOf(), entry, nowMs + 16 * 60_000).kind, "apply");
  });
});

describe("an entry the inbox parser would refuse", () => {
  test("is skipped as invalid, whatever it holds", () => {
    assert.deepEqual(decideProposed(logOf(), { id: "x", kind: "diaper", at: "2026-10-24T13:00:00", condition: "wet" }, nowMs), {
      kind: "skip",
      reason: "invalid",
    });
    assert.deepEqual(decideProposed(logOf(), null, nowMs), { kind: "skip", reason: "invalid" });
  });
});

test("an applied entry keeps the log's other fields", () => {
  const log: LogState = { ...logOf(), locale: "en", baby: { name: "Lia", birthDate: "2026-05-01" } };
  const next = applyProposedEntry(log, diaper("d1", "2026-10-24T13:00:00.000Z"), NOW);
  assert.equal(next.locale, "en");
  assert.equal(next.baby.name, "Lia");
  assert.equal(next.entries.length, 1);
});
