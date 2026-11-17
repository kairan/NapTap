import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import {
  afterRestore,
  answerStands,
  askedVersionOf,
  copyRecord,
  keepAnswer,
  recordForPlan,
  restoreOutcome,
  restoreStep,
  startEmptyRecord,
} from "./answers.ts";
import { newRecord } from "./link.ts";
import { phaseOf } from "./phase.ts";
import { failed, idle, loading, ok } from "@/naptap/domain/remote.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "./snapshot.ts";

const entry = (id: string): LogState["entries"][number] => ({
  id,
  kind: "diaper",
  at: "2026-10-20T08:00:00.000Z",
  condition: "wet",
  note: "",
});
const phoneLog: LogState = { ...emptyState(), entries: [entry("phone")] };
const cloudLog: LogState = { ...emptyState(), entries: [entry("cloud")] };
const server = {
  kind: "ok" as const,
  version: 3,
  hash: hashState(cloudLog),
  body: snapshotJson(snapshotOf(cloudLog)),
  summary: summarizeSnapshot(snapshotOf(cloudLog)),
};

test("an answer stands only against the record the question was asked against", () => {
  assert.ok(answerStands(null, null));
  assert.ok(answerStands("r1", "r1"));
  assert.ok(!answerStands(null, "r1"));
  assert.ok(!answerStands("r1", null));
  assert.ok(!answerStands("r1", "r2"));
});

test("Copy links without a hash; Start empty links with the cleared log's hash", () => {
  assert.deepEqual(copyRecord("acc"), newRecord("acc", null));
  assert.ok(copyRecord("acc").uploadedHash === null);
  assert.equal(startEmptyRecord("acc", emptyState()).uploadedHash, hashState(emptyState()));
});

test("Keep links at the version the screen described, or at 0 when it had none", () => {
  assert.deepEqual(keepAnswer("acc", 3, server), { kind: "write", record: newRecord("acc", null, 3) });
  assert.deepEqual(keepAnswer("acc", 0, { kind: "none" }), { kind: "write", record: newRecord("acc", null, 0) });
});

test("Keep asks again, and writes nothing, when the cloud copy moved since the screen", () => {
  assert.deepEqual(keepAnswer("acc", 2, server), {
    kind: "ask-again",
    plan: { kind: "choose", server: server.summary, version: 3 },
  });
  // A copy that was there and is gone, and one that was not and now is.
  assert.deepEqual(keepAnswer("acc", 2, { kind: "none" }), {
    kind: "ask-again",
    plan: { kind: "choose", server: null, version: 0 },
  });
  assert.equal(keepAnswer("acc", 0, server).kind, "ask-again");
});

test("Keep writes nothing when the cloud copy could not be read", () => {
  assert.deepEqual(keepAnswer("acc", 3, { kind: "failed" }), { kind: "failed" });
  assert.deepEqual(keepAnswer("acc", 3, { kind: "unauthorized" }), { kind: "failed" });
});

test("a restore only to an empty phone leaves a phone with a log alone", () => {
  assert.deepEqual(restoreStep(phoneLog, server.body, true), { kind: "phone-has-log" });
  const step = restoreStep(phoneLog, server.body, false);
  assert.equal(step.kind, "restored");
  assert.deepEqual(step.kind === "restored" && step.next.entries.map((e) => e.id), ["cloud"]);
  assert.equal(restoreStep(emptyState(), server.body, true).kind, "restored");
});

test("a restore of a copy that cannot be read changes nothing", () => {
  assert.deepEqual(restoreStep(emptyState(), "{not json", false), { kind: "unreadable" });
});

test("how a restore ended: restored only when the log was saved", () => {
  const step = restoreStep(emptyState(), server.body, true);
  assert.equal(restoreOutcome(step, true), "restored");
  assert.equal(restoreOutcome(step, false), "failed");
  assert.equal(restoreOutcome({ kind: "phone-has-log" }, false), "phone-has-log");
  assert.equal(restoreOutcome({ kind: "unreadable" }, true), "failed");
  assert.equal(restoreOutcome(null, false), "failed");
});

test("after a restore: done, the choice for a phone that got a log, or a failure", () => {
  assert.deepEqual(afterRestore("restored", server), { kind: "done" });
  assert.deepEqual(afterRestore("phone-has-log", server), {
    kind: "choose",
    plan: { kind: "choose", server: server.summary, version: 3 },
  });
  assert.deepEqual(afterRestore("failed", server), { kind: "failed" });
});

test("a plan that needs no answer links at once; the others wait", () => {
  const now = "2026-10-20T09:00:00.000Z";
  assert.deepEqual(recordForPlan("acc", phoneLog, { kind: "link-empty" }, now), newRecord("acc", phoneLog));
  assert.deepEqual(
    recordForPlan("acc", phoneLog, { kind: "link-same", version: 4 }, now),
    newRecord("acc", phoneLog, 4, now),
  );
  assert.ok(recordForPlan("acc", phoneLog, { kind: "ask-copy" }, now) === null);
  assert.ok(recordForPlan("acc", phoneLog, { kind: "choose", server: null, version: 0 }, now) === null);
});

test("the screen follows the session, then the plan, then the link", () => {
  const retry = () => undefined;
  const base = {
    enabled: true,
    session: { signedIn: true },
    plan: null,
    phoneHasLog: false,
    linked: false,
    planFailed: false,
    retry,
  } as const;
  assert.deepEqual(phaseOf({ ...base, enabled: false }), idle);
  assert.deepEqual(phaseOf({ ...base, session: "loading" }), loading);
  assert.deepEqual(phaseOf({ ...base, session: "unreachable" }), failed(retry));
  assert.deepEqual(phaseOf({ ...base, session: { signedIn: false } }), ok("signed-out"));
  assert.deepEqual(phaseOf({ ...base, plan: { kind: "choose", server: null, version: 0 } }), ok("choose"));
  const offer = { kind: "offer-restore", server: server.summary, version: server.version } as const;
  assert.deepEqual(phaseOf({ ...base, plan: offer }), ok("offer-restore"));
  assert.deepEqual(phaseOf({ ...base, plan: offer, phoneHasLog: true }), ok("choose"));
  assert.deepEqual(phaseOf({ ...base, linked: true }), ok("linked"));
  assert.deepEqual(phaseOf({ ...base, plan: { kind: "ask-copy" } }), ok("ask-copy"));
  assert.deepEqual(phaseOf(base), loading);
});

test("a session or a plan that could not be read fails with the retry it was given, never loading", () => {
  let retried = 0;
  const retry = () => void (retried += 1);
  const base = { enabled: true, plan: null, phoneHasLog: false, linked: false, retry } as const;
  for (const input of [
    { ...base, session: "unreachable", planFailed: false },
    { ...base, session: { signedIn: true }, planFailed: true },
  ] as const) {
    const phase = phaseOf(input);
    assert.equal(phase.kind, "error");
    if (phase.kind === "error") phase.retry();
  }
  assert.equal(retried, 2);
});

test("Keep from an offer that became the choice is asked against the offer's version", () => {
  // The parent logged on an empty phone while the offer to restore was up: the screen is the
  // choice now, and Keep must not read the unchanged copy as one that moved.
  const offer = { kind: "offer-restore", server: server.summary, version: server.version } as const;
  assert.equal(askedVersionOf(offer), 3);
  assert.equal(keepAnswer("acct", askedVersionOf(offer), server).kind, "write");
  assert.equal(askedVersionOf(null), 0);
  assert.equal(askedVersionOf({ kind: "ask-copy" }), 0);
});
