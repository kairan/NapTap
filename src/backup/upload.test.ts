import assert from "node:assert/strict";
import { beforeEach, test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import { clearLog, newRecord } from "./link.ts";
import type { BackupRecord } from "./record.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "./snapshot.ts";
import { runUpload, type BackupApi, type GetResult, type PutResult } from "./upload.ts";

const dose = (id: string): LogState["entries"][number] => ({
  id,
  kind: "diaper",
  at: "2026-10-20T08:00:00.000Z",
  condition: "wet",
  note: "",
});
const logOf = (...ids: string[]): LogState => ({ ...emptyState(), entries: ids.map(dose) });

type Fake = {
  state: LogState;
  record: BackupRecord | null;
  puts: { accountId: string; baseVersion: number; hash: string; body: string }[];
  getIds: string[];
  gets: number;
  put: PutResult | (() => PutResult);
  get: GetResult;
};

let fake: Fake;

let synced: LogState[];

function run(accountId = "acc") {
  const api: BackupApi = {
    async put(request) {
      fake.puts.push(request);
      return typeof fake.put === "function" ? fake.put() : fake.put;
    },
    async get(id) {
      fake.getIds.push(id);
      fake.gets += 1;
      return fake.get;
    },
  };
  return runUpload(
    {
      api,
      loadState: () => fake.state,
      loadRecord: () => fake.record,
      saveRecord: (record) => void (fake.record = record),
      now: () => new Date("2026-10-22T14:32:00.000Z"),
      synced: (copied) => void synced.push(copied),
    },
    accountId,
  );
}

function serverHas(state: LogState, version: number): GetResult {
  const snapshot = snapshotOf(state);
  return {
    kind: "ok",
    version,
    hash: hashState(state),
    body: snapshotJson(snapshot),
    summary: summarizeSnapshot(snapshot),
  };
}

beforeEach(() => {
  synced = [];
  fake = {
    state: logOf("a"),
    record: newRecord("acc", null),
    puts: [],
    getIds: [],
    gets: 0,
    put: { kind: "ok", version: 1 },
    get: { kind: "none" },
  };
});

test("not linked: nothing is uploaded, whatever the trigger", async () => {
  fake.record = null;
  assert.deepEqual(await run(), { kind: "not-linked" });
  fake.record = newRecord("other", null);
  assert.deepEqual(await run(), { kind: "not-linked" });
  assert.equal(fake.puts.length, 0);
});

test("uploads the saved log from the base version and records the answer", async () => {
  assert.deepEqual(await run(), { kind: "uploaded", version: 1 });
  assert.equal(fake.puts[0].baseVersion, 0);
  assert.equal(fake.puts[0].hash, hashState(fake.state));
  assert.equal(fake.puts[0].body, snapshotJson(snapshotOf(fake.state)));
  assert.equal(fake.record?.version, 1);
  assert.equal(fake.record?.uploadedHash, hashState(fake.state));
  assert.ok(fake.record?.pending === null);
  assert.equal(fake.record?.uploadedAt, "2026-10-22T14:32:00.000Z");
});

test("a log that is not waiting is not uploaded", async () => {
  fake.record = newRecord("acc", fake.state, 3);
  assert.deepEqual(await run(), { kind: "nothing-waiting" });
  assert.equal(fake.puts.length, 0);
});

test("changing the language does not make the log waiting", async () => {
  fake.record = newRecord("acc", fake.state, 3);
  fake.state = { ...fake.state, locale: "en", skyTheme: "night" };
  assert.deepEqual(await run(), { kind: "nothing-waiting" });
});

test("pending is written before the request is sent", async () => {
  fake.put = () => {
    assert.deepEqual(fake.record?.pending, { hash: hashState(fake.state), baseVersion: 0 });
    return { kind: "ok", version: 1 };
  };
  await run();
});

test("a 409 clears pending and asks the parent to choose", async () => {
  const other = logOf("x", "y");
  fake.put = {
    kind: "conflict",
    version: 4,
    hash: hashState(other),
    summary: summarizeSnapshot(snapshotOf(other)),
  };
  const outcome = await run();
  assert.equal(outcome.kind, "choice");
  assert.equal(outcome.kind === "choice" && outcome.version, 4);
  assert.ok(fake.record?.pending === null);
  assert.equal(fake.record?.version, 0);
});

test("a failed upload leaves the log waiting and pending set", async () => {
  fake.put = { kind: "failed" };
  assert.deepEqual(await run(), { kind: "failed" });
  assert.deepEqual(fake.record?.pending, { hash: hashState(fake.state), baseVersion: 0 });
  assert.ok(fake.record?.uploadedHash === null);
});

test("an answer that arrives after the phone was unlinked does not bring the record back", async () => {
  fake.put = () => {
    fake.record = null;
    return { kind: "ok", version: 1 };
  };
  await run();
  assert.ok(fake.record === null);
  fake.record = newRecord("acc", null);
  fake.put = () => {
    fake.record = null;
    return { kind: "unauthorized" };
  };
  assert.deepEqual(await run(), { kind: "signed-out" });
  assert.ok(fake.record === null);
});

test("signed out mid-upload clears pending and stops", async () => {
  fake.put = { kind: "unauthorized" };
  assert.deepEqual(await run(), { kind: "signed-out" });
  assert.ok(fake.record?.pending === null);
});

test("lost response: the earlier upload landed, so the phone adopts it and sends only the new dose", async () => {
  const uploaded = logOf("a");
  fake.record = { ...newRecord("acc", null, 0), pending: { hash: hashState(uploaded), baseVersion: 0 } };
  fake.state = logOf("a", "dose");
  fake.get = serverHas(uploaded, 1);
  fake.put = { kind: "ok", version: 2 };
  assert.deepEqual(await run(), { kind: "uploaded", version: 2 });
  assert.equal(fake.gets, 1);
  assert.equal(fake.puts.length, 1);
  assert.equal(fake.puts[0].baseVersion, 1);
  assert.equal(fake.puts[0].hash, hashState(fake.state));
});

test("lost response, and the log did not change: adopts the version and has nothing to send", async () => {
  fake.record = { ...newRecord("acc", null, 0), pending: { hash: hashState(fake.state), baseVersion: 0 } };
  fake.get = serverHas(fake.state, 1);
  assert.deepEqual(await run(), { kind: "nothing-waiting" });
  assert.equal(fake.puts.length, 0);
  assert.equal(fake.record?.version, 1);
  assert.ok(fake.record?.pending === null);
});

test("lost request: the server never saw it, so pending is cleared and the upload is sent again", async () => {
  fake.record = { ...newRecord("acc", null, 2), pending: { hash: hashState(fake.state), baseVersion: 2 } };
  fake.get = serverHas(logOf("older"), 2);
  fake.put = { kind: "ok", version: 3 };
  assert.deepEqual(await run(), { kind: "uploaded", version: 3 });
  assert.equal(fake.puts[0].baseVersion, 2);
});

test("lost first upload with an empty server: pending is cleared and it is sent again", async () => {
  fake.record = { ...newRecord("acc", null, 0), pending: { hash: hashState(fake.state), baseVersion: 0 } };
  fake.get = { kind: "none" };
  assert.deepEqual(await run(), { kind: "uploaded", version: 1 });
});

test("lost response, but the backup moved on to another log: the parent chooses", async () => {
  fake.record = { ...newRecord("acc", null, 2), pending: { hash: hashState(fake.state), baseVersion: 2 } };
  fake.get = serverHas(logOf("elsewhere"), 5);
  const outcome = await run();
  assert.equal(outcome.kind, "choice");
  assert.equal(outcome.kind === "choice" && outcome.version, 5);
  assert.equal(fake.puts.length, 0);
});

test("lost response and the backup is gone: the choice has no summary and version 0", async () => {
  fake.record = { ...newRecord("acc", null, 2), pending: { hash: hashState(fake.state), baseVersion: 2 } };
  fake.get = { kind: "none" };
  assert.deepEqual(await run(), { kind: "choice", server: null, version: 0 });
});

test("a network failure while settling stops without sending", async () => {
  fake.record = { ...newRecord("acc", null, 0), pending: { hash: "x", baseVersion: 0 } };
  fake.get = { kind: "failed" };
  assert.deepEqual(await run(), { kind: "failed" });
  assert.equal(fake.puts.length, 0);
});

test("after Start empty only the new log is uploaded, never the old one", async () => {
  const cleared = clearLog(logOf("old"));
  fake.state = cleared;
  fake.record = newRecord("acc", cleared);
  assert.deepEqual(await run(), { kind: "nothing-waiting" });
  assert.equal(fake.puts.length, 0);
  fake.state = { ...cleared, entries: [dose("new")] };
  assert.deepEqual(await run(), { kind: "uploaded", version: 1 });
  assert.equal(fake.puts[0].body.includes("old"), false);
  assert.equal(fake.puts[0].body.includes("new"), true);
});

test("a 200 upload tells the listeners which log the copy now holds", async () => {
  await run();
  assert.deepEqual(synced, [fake.state]);
});

test("nothing waiting means the copy already holds the log, and says so", async () => {
  fake.record = newRecord("acc", fake.state, 1);
  assert.deepEqual(await run(), { kind: "nothing-waiting" });
  assert.deepEqual(synced, [fake.state]);
});

test("nothing is announced for an upload that did not land, or a phone that is not linked", async () => {
  fake.put = { kind: "failed" };
  await run();
  fake.put = { kind: "conflict", version: 4, hash: "h", summary: { entryCount: 0, latestEntryAt: null, adjustedAges: 0 } };
  await run();
  fake.record = null;
  await run();
  assert.deepEqual(synced, []);
});

test("the upload and the read before it say which account the phone is linked to", async () => {
  fake.record = { ...newRecord("acc", null, 0), pending: { hash: "x", baseVersion: 0 } };
  fake.get = { kind: "none" };
  await run();
  assert.deepEqual(fake.getIds, ["acc"]);
  assert.equal(fake.puts[0].accountId, "acc");
});

test("a server that says the session is another account stops the upload as signed out", async () => {
  // The client maps `401 wrong-account` to unauthorized: the tab refreshes who is signed in.
  fake.put = { kind: "unauthorized" };
  assert.deepEqual(await run(), { kind: "signed-out" });
  assert.ok(fake.record?.pending === null);
  assert.ok(fake.record?.uploadedHash === null);
});

test("a record another tab wrote during the request is not overwritten by a 409", async () => {
  // Restore in another tab linked the phone at version 7 while this PUT was out.
  const restored = newRecord("acc", logOf("cloud"), 7, "2026-10-22T14:00:00.000Z");
  fake.put = () => {
    fake.record = restored;
    return { kind: "conflict", version: 7, hash: "h", summary: { entryCount: 1, latestEntryAt: null, adjustedAges: 0 } };
  };
  const outcome = await run();
  assert.equal(outcome.kind, "superseded");
  assert.deepEqual(fake.record, restored);
});

test("a record another tab wrote during the request is not overwritten by a 200 either", async () => {
  const kept = newRecord("acc", null, 9);
  fake.put = () => {
    fake.record = kept;
    return { kind: "ok", version: 1 };
  };
  assert.equal((await run()).kind, "superseded");
  assert.deepEqual(fake.record, kept);
  assert.deepEqual(synced, []);
});

test("a record another tab wrote while settling a lost answer is not overwritten", async () => {
  fake.record = { ...newRecord("acc", null, 2), pending: { hash: hashState(fake.state), baseVersion: 2 } };
  const kept = newRecord("acc", null, 5);
  const server = serverHas(logOf("older"), 2);
  const api: BackupApi = {
    async put() {
      return { kind: "ok", version: 3 };
    },
    async get() {
      fake.record = kept;
      return server;
    },
  };
  const outcome = await runUpload(
    {
      api,
      loadState: () => fake.state,
      loadRecord: () => fake.record,
      saveRecord: (record) => void (fake.record = record),
      now: () => new Date("2026-10-22T14:32:00.000Z"),
    },
    "acc",
  );
  assert.equal(outcome.kind, "superseded");
  assert.deepEqual(fake.record, kept);
});
