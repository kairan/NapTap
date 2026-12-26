import assert from "node:assert/strict";
import { beforeEach, describe, test } from "vitest";
import { commitState } from "@/naptap/storage/commit.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { BreastEntry, LogEntry, LogState } from "@/naptap/domain/types.ts";
import type { AckResult, GetInboxResult, InboxApi } from "./client.ts";
import { ackSynced, confirmBatch, discardBatch, runPull, undoApplied, type PullDeps } from "./pull.ts";
import { forgetApplied, type InboxRecord } from "./record.ts";
import type { Ack, ExpiredItem, PendingItem } from "./types.ts";

const NOW = new Date("2026-10-24T14:00:00.000Z");

type Fake = {
  state: LogState;
  saveWorks: boolean;
  record: InboxRecord | null;
  server: PendingItem[];
  expired: ExpiredItem[];
  acks: Ack[][];
  /** Expiry notices the phone has said it recorded. */
  expiredAcks: string[];
  get: GetInboxResult["kind"];
  ack: AckResult["kind"];
  active: boolean;
  /** Runs while a request or a Save is in flight: what a tap on Conta does at that moment. */
  duringGet?: () => void;
  /** The phone's clock, in ms; a test moves it to make a request slow. */
  clockMs: number;
  duringCommit?: () => void;
};

let fake: Fake;
let batch: number;
// How each commit was asked for: a pull is quiet, a Desfazer is the parent's own tap.
let commitOptions: ({ quiet?: boolean } | undefined)[];

const api: InboxApi = {
  async get() {
    fake.duringGet?.();
    if (fake.get !== "ok") return { kind: fake.get } as GetInboxResult;
    const expired = fake.expired;
    fake.expired = [];
    return { kind: "ok", items: [...fake.server], expired };
  },
  async ack(acks, expired = []) {
    if (fake.ack !== "ok") return { kind: fake.ack } as AckResult;
    fake.expiredAcks.push(...expired);
    // A request that only names recorded expiries has no acks of its own to count.
    if (acks.length > 0) fake.acks.push(acks);
    const gone = new Set(acks.map((ack) => ack.id));
    fake.server = fake.server.filter((item) => !gone.has(item.id));
    return { kind: "ok" };
  },
};

function deps(): PullDeps {
  return {
    api,
    loadState: () => fake.state,
    commit(recipe, options) {
      commitOptions.push(options);
      fake.duringCommit?.();
      const result = commitState(fake.state, recipe, () => fake.saveWorks, new Date(fake.clockMs));
      fake.state = result.state;
      return result.outcome;
    },
    loadRecord: () => fake.record,
    saveRecord: (record) => void (fake.record = record),
    active: () => fake.active,
    now: () => new Date(fake.clockMs),
  };
}

const pull = (mode: "apply" | "peek" = "apply") => runPull(deps(), "acc", mode);

/** A POST as the server stores it: items that share a batch id. */
function post(entries: LogEntry[], heard?: string, batchId = `batch-${(batch += 1)}`) {
  for (const entry of entries) {
    fake.server.push({
      id: entry.id,
      batchId,
      entry,
      ...(heard ? { heard } : {}),
      createdAt: new Date(NOW.getTime() - 60_000 + fake.server.length).toISOString(),
    });
  }
  return batchId;
}

const feed = (id: string, startedAt: string, endedAt: string | null): BreastEntry => ({
  id,
  kind: "breast",
  startedAt,
  endedAt,
  runs: [{ side: "left", startedAt, endedAt }],
  note: "",
});
const feed15 = (id = "b1") => feed(id, "2026-10-24T13:45:00.000Z", "2026-10-24T14:00:00.000Z");
const openSleep = (id = "s1", start = "2026-10-24T13:00:00.000Z"): LogEntry => ({
  id,
  kind: "sleep",
  startedAt: start,
  endedAt: null,
  note: "",
});
const diaper = (id: string, at: string): LogEntry => ({ id, kind: "diaper", at, condition: "wet", note: "" });

const ids = () => fake.state.entries.map((entry) => entry.id);

beforeEach(() => {
  batch = 0;
  commitOptions = [];
  fake = {
    state: emptyState(),
    saveWorks: true,
    record: null,
    server: [],
    expired: [],
    acks: [],
    expiredAcks: [],
    get: "ok",
    ack: "ok",
    active: true,
    clockMs: NOW.getTime(),
  };
});

describe("a linked phone", () => {
  test("applies two items with their own ids, and holds the applied acks until the copy lands", async () => {
    post([feed15(), openSleep()], "mamou 15 minutos, dormiu às 14h");
    const outcome = await pull();
    assert.equal(outcome.kind, "pulled");
    if (outcome.kind !== "pulled") return;
    assert.deepEqual(outcome.applied.map((item) => item.id), ["b1", "s1"]);
    assert.deepEqual(ids().sort(), ["b1", "s1"]);
    // Nothing is acked yet: Restore could still wipe the only copy.
    assert.deepEqual(fake.acks, []);
    assert.equal(fake.server.length, 2);
    assert.deepEqual(fake.record?.unacked.map((item) => item.status), ["applied", "applied"]);
    assert.equal(fake.record?.outcomes[0].heard, "mamou 15 minutos, dormiu às 14h");

    // A second pull does not apply them again.
    const again = await pull();
    assert.ok(again.kind === "pulled" && again.applied.length === 0 && again.skipped.length === 0);
    assert.equal(fake.state.entries.length, 2);

    // The 200 upload held both: the acks go, the server forgets them.
    assert.equal(await ackSynced(deps(), "acc", fake.state), "ok");
    assert.deepEqual(fake.acks, [[{ id: "b1", status: "applied" }, { id: "s1", status: "applied" }]]);
    assert.deepEqual(fake.server, []);
    assert.deepEqual(fake.record?.unacked, []);
    // The outcome stays for Conta after the row is gone.
    assert.equal(fake.record?.outcomes.filter((o) => o.status === "applied").length, 2);
  });

  test("the sleeps of one POST land by when they happened, so each gets the right kind", async () => {
    const local = (hour: number, minute: number, day = 23) => new Date(2026, 9, day, hour, minute).toISOString();
    const sleep = (id: string, startedAt: string, endedAt: string): LogEntry => ({ id, kind: "sleep", startedAt, endedAt, note: "" });
    fake.state = {
      ...emptyState(),
      baby: { name: "Isaac", birthDate: "2026-02-01" },
      entries: [sleep("last-night", local(19, 0, 22), local(6, 8))],
    };
    post([
      sleep("night", local(17, 43), local(6, 0, 24)),
      { id: "bad", kind: "sleep" } as LogEntry,
      sleep("nap-2", local(13, 13), local(14, 28)),
      sleep("nap-1", local(8, 43), local(9, 58)),
    ]);
    for (const item of fake.server) item.createdAt = NOW.toISOString();
    await pull();
    const landed = fake.state.entries.flatMap((entry) => (entry.kind === "sleep" ? [[entry.id, entry.sleepKind]] : []));
    assert.deepEqual(landed.slice(1), [
      ["nap-1", "nap"],
      ["nap-2", "nap"],
      ["night", "night"],
    ]);
  });

  test("only the ids the uploaded snapshot holds are acked", async () => {
    post([feed15()]);
    await pull();
    const before = fake.state;
    post([openSleep()]);
    await pull();
    await ackSynced(deps(), "acc", { ...before });
    assert.deepEqual(fake.acks, [[{ id: "b1", status: "applied" }]]);
    assert.deepEqual(fake.record?.unacked.map((item) => item.id), ["s1"]);
  });

  test("a lost ack is retried, and the row is never applied twice", async () => {
    post([feed15()]);
    await pull();
    fake.ack = "failed";
    assert.equal(await ackSynced(deps(), "acc", fake.state), "failed");
    assert.equal(fake.record?.unacked.length, 1);
    fake.ack = "ok";
    await pull();
    assert.equal(fake.state.entries.length, 1);
    assert.deepEqual(fake.acks, [[{ id: "b1", status: "applied" }]]);
    assert.deepEqual(fake.record?.unacked, []);
  });

  test("an open breast already running: the finished feed is skipped and acked at once", async () => {
    fake.state = { ...emptyState(), entries: [feed("hand", "2026-10-24T13:00:00.000Z", null)] };
    post([feed15()]);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled");
    if (outcome.kind !== "pulled") return;
    assert.deepEqual(outcome.skipped.map((item) => [item.id, item.reason]), [["b1", "open-breast"]]);
    assert.deepEqual(ids(), ["hand"]);
    assert.deepEqual(fake.acks, [[{ id: "b1", status: "skipped" }]]);
    assert.deepEqual(fake.server, []);
    assert.equal(fake.record?.outcomes[0].status, "skipped");
    assert.equal(fake.record?.outcomes[0].reason, "open-breast");
  });

  test("a duplicate of a hand-logged diaper is skipped as an overlap", async () => {
    fake.state = { ...emptyState(), entries: [diaper("hand", "2026-10-24T13:30:00.000Z")] };
    post([diaper("d1", "2026-10-24T13:31:00.000Z")]);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.skipped[0].reason === "overlap");
    assert.deepEqual(ids(), ["hand"]);
  });

  test("an id the log already has is skipped without a second row", async () => {
    fake.state = { ...emptyState(), entries: [diaper("d1", "2026-10-24T09:00:00.000Z")] };
    post([diaper("d1", "2026-10-24T13:31:00.000Z")]);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.skipped[0].reason === "in-log");
    assert.equal(fake.state.entries.length, 1);
    assert.deepEqual(fake.acks, [[{ id: "d1", status: "skipped" }]]);
  });

  test("an end 2 minutes ahead of the phone applies; 20 minutes ahead stays pending, not acked", async () => {
    post([feed("near", "2026-10-24T13:47:00.000Z", "2026-10-24T14:02:00.000Z")]);
    post([diaper("far", "2026-10-24T14:20:00.000Z")]);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled");
    if (outcome.kind !== "pulled") return;
    assert.deepEqual(outcome.applied.map((item) => item.id), ["near"]);
    assert.equal(outcome.waiting, 1);
    assert.deepEqual(fake.server.map((item) => item.id), ["near", "far"]);
    assert.ok(!fake.record?.unacked.some((item) => item.id === "far"));
    assert.equal(fake.record?.waiting, 1);
  });

  test("a pull saves quietly, so a failed Save never raises the save-failed notice", async () => {
    post([diaper("d1", "2026-10-24T13:00:00.000Z"), diaper("d2", "2026-10-24T13:10:00.000Z")]);
    await pull();
    assert.deepEqual(commitOptions, [{ quiet: true }, { quiet: true }]);
  });

  test("a failed Save stops the batch, acks nothing, and the next pull tries again", async () => {
    post([diaper("d1", "2026-10-24T13:00:00.000Z"), diaper("d2", "2026-10-24T13:10:00.000Z")]);
    fake.saveWorks = false;
    const failed = await pull();
    assert.ok(failed.kind === "pulled" && failed.saveFailed && failed.applied.length === 0);
    assert.deepEqual(ids(), []);
    assert.deepEqual(fake.acks, []);
    assert.deepEqual(fake.record?.unacked, []);
    assert.equal(fake.record?.waiting, 2);
    fake.saveWorks = true;
    const retried = await pull();
    assert.ok(retried.kind === "pulled" && retried.applied.length === 2);
  });

  test("a row the parent deletes before the ack is acked as discarded and does not come back", async () => {
    post([feed15()]);
    await pull();
    fake.state = { ...fake.state, entries: [] };
    await pull();
    assert.deepEqual(fake.acks, [[{ id: "b1", status: "discarded" }]]);
    assert.deepEqual(ids(), []);
    assert.equal(fake.record?.outcomes[0].status, "discarded");
    // The assistant retries the same id: the server tombstone answers, not this phone's code,
    // so here the item simply is not pending any more.
    assert.deepEqual(fake.server, []);
  });

  test("nothing is judged when the saved log cannot be read", async () => {
    post([feed15()]);
    const outcome = await runPull({ ...deps(), loadState: () => null }, "acc", "apply");
    assert.deepEqual(outcome, { kind: "failed" });
    assert.deepEqual(fake.acks, []);
    assert.deepEqual(ids(), []);
  });

  test("after a Restore replaces the log, still-pending items apply onto the restored log", async () => {
    post([feed15()]);
    await pull();
    // 409, then Restore: the log is replaced and the phone forgets what it had applied.
    const restored: LogState = { ...emptyState(), entries: [diaper("old", "2026-10-23T09:00:00.000Z")] };
    fake.state = restored;
    assert.ok(fake.record);
    fake.record = forgetApplied(fake.record);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.applied.map((item) => item.id).join() === "b1");
    assert.deepEqual(ids().sort(), ["b1", "old"]);
    assert.deepEqual(fake.acks, []);
  });

  test("an expiry never replaces what the phone already knows about that id", async () => {
    post([feed15()]);
    await pull();
    // A week offline: the server drops the item it never got an ack for, and says so.
    fake.expired = [{ id: "b1" }];
    await pull();
    const outcomes = fake.record?.outcomes.filter((outcome) => outcome.id === "b1");
    assert.deepEqual(outcomes?.map((outcome) => outcome.status), ["applied"]);
    assert.deepEqual(ids(), ["b1"]);
  });

  test("the skew budget is measured on the clock after the answer, not before the request", async () => {
    // An end six minutes ahead when the phone asked is four minutes ahead after a slow answer.
    post([feed("late", "2026-10-24T13:50:00.000Z", "2026-10-24T14:06:00.000Z")]);
    fake.duringGet = () => {
      fake.clockMs += 2 * 60_000;
    };
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.applied.map((item) => item.id).join() === "late");
  });

  test("expiry notices are acknowledged once the phone has them, and not before", async () => {
    fake.expired = [{ id: "gone", heard: "mamou" }];
    fake.get = "failed";
    await pull();
    // The answer never came: nothing was recorded, nothing is acknowledged.
    assert.deepEqual(fake.expiredAcks, []);
    fake.get = "ok";
    await pull();
    assert.deepEqual(fake.expiredAcks, ["gone"]);
    assert.equal(fake.record?.outcomes[0].status, "expired");
  });

  test("expired items are recorded once, as outcomes", async () => {
    fake.expired = [{ id: "gone", heard: "mamou" }];
    await pull();
    await pull();
    const expired = fake.record?.outcomes.filter((outcome) => outcome.status === "expired");
    assert.deepEqual(expired?.map((outcome) => [outcome.id, outcome.heard]), [["gone", "mamou"]]);
  });

  test("a signed-out answer stops the pull", async () => {
    fake.get = "unauthorized";
    assert.deepEqual(await pull(), { kind: "signed-out" });
    fake.get = "ok";
    // Skipped ids are acked at once, so a signed-out ack answer shows up in the pull.
    fake.state = { ...emptyState(), entries: [diaper("d1", "2026-10-24T09:00:00.000Z")] };
    post([diaper("d1", "2026-10-24T13:00:00.000Z")]);
    fake.ack = "unauthorized";
    assert.deepEqual(await pull(), { kind: "signed-out" });
    fake.ack = "ok";
    fake.get = "failed";
    assert.deepEqual(await pull(), { kind: "failed" });
  });

  test("an answer that arrives after the phone was unlinked writes no record and no row", async () => {
    post([diaper("d1", "2026-10-24T13:00:00.000Z")]);
    // The account is deleted while the GET is out.
    fake.duringGet = () => {
      fake.active = false;
    };
    assert.deepEqual(await pull(), { kind: "failed" });
    // What was written before the request (nothing to remember) may be there; nothing after it is.
    assert.deepEqual(fake.record?.unacked ?? [], []);
    assert.deepEqual(fake.record?.outcomes ?? [], []);
    assert.deepEqual(ids(), []);
    assert.deepEqual(fake.acks, []);
  });

  test("unlinked in the middle of a batch: the rows after that are not added", async () => {
    post([diaper("d1", "2026-10-24T13:00:00.000Z"), diaper("d2", "2026-10-24T13:10:00.000Z")]);
    fake.duringCommit = () => {
      fake.active = false;
      fake.duringCommit = undefined;
    };
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.applied.length === 1);
    assert.deepEqual(ids(), ["d1"]);
  });

  test("a peek that was stopped writes nothing either", async () => {
    post([diaper("d1", "2026-10-24T13:00:00.000Z")]);
    fake.duringGet = () => {
      fake.active = false;
    };
    assert.deepEqual(await pull("peek"), { kind: "failed" });
    assert.ok(fake.record === null);
  });

  test("another account's record is not reused", async () => {
    fake.record = { ...forgetApplied(fake.record ?? emptyRecord("other")), accountId: "other", unacked: [{ id: "d1", status: "applied" }] };
    post([diaper("d1", "2026-10-24T13:00:00.000Z")]);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.applied.length === 1);
    assert.equal(fake.record?.accountId, "acc");
  });
});

function emptyRecord(accountId: string): InboxRecord {
  return { accountId, unacked: [], outcomes: [], held: [], confirmed: [], waiting: 0, lastPullAt: null };
}

describe("a signed-in phone that is not linked", () => {
  test("looks and counts but never changes the log or acks", async () => {
    post([feed15(), openSleep()]);
    const outcome = await pull("peek");
    assert.ok(outcome.kind === "pulled" && outcome.waiting === 2 && outcome.applied.length === 0);
    assert.deepEqual(ids(), []);
    assert.deepEqual(fake.acks, []);
    assert.equal(fake.record?.waiting, 2);
  });

  test("records an expiry it is told about", async () => {
    fake.expired = [{ id: "gone" }];
    await pull("peek");
    assert.equal(fake.record?.outcomes[0].status, "expired");
  });
});

describe("a batch of more than ten", () => {
  const eleven = () =>
    Array.from({ length: 11 }, (_, i) => diaper(`big${i}`, new Date(NOW.getTime() - (i + 1) * 10 * 60_000).toISOString()));

  test("waits for the parent; a later two-item POST is a new batch and applies", async () => {
    const big = post(eleven());
    const first = await pull();
    assert.ok(first.kind === "pulled");
    if (first.kind !== "pulled") return;
    assert.equal(first.applied.length, 0);
    assert.deepEqual(first.held, [{ batchId: big, count: 11 }]);
    assert.equal(first.waiting, 11);
    assert.deepEqual(ids(), []);

    post([feed15("small1"), openSleep("small2")]);
    const second = await pull();
    assert.ok(second.kind === "pulled");
    if (second.kind !== "pulled") return;
    assert.deepEqual(second.applied.map((item) => item.id), ["small1", "small2"]);
    assert.equal(second.waiting, 11);
  });

  test("ten is not held", async () => {
    post(eleven().slice(0, 10));
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.applied.length === 10 && outcome.held.length === 0);
  });

  test("confirming applies the batch on the next pull", async () => {
    const big = post(eleven());
    await pull();
    assert.ok(fake.record);
    fake.record = confirmBatch(fake.record, big);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.applied.length === 11 && outcome.held.length === 0);
    assert.equal(fake.state.entries.length, 11);
  });

  test("a batch stays held when only some of its items are left", async () => {
    const big = post(eleven());
    await pull();
    fake.server = fake.server.filter((item) => Number(item.id.slice(3)) < 3);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled");
    if (outcome.kind !== "pulled") return;
    assert.equal(outcome.applied.length, 0);
    assert.deepEqual(outcome.held, [{ batchId: big, count: 3 }]);
  });
});

describe("a tap on Conta while a pull is in flight", () => {
  test("a Restore during the GET is not undone by the pull's own write", async () => {
    post([feed15()]);
    await pull();
    // The parent restores while the next pull waits on the server: the log is replaced, and
    // the rows the phone applied are forgotten so they apply again onto it.
    fake.duringGet = () => {
      fake.state = { ...emptyState(), entries: [diaper("old", "2026-10-23T09:00:00.000Z")] };
      assert.ok(fake.record);
      fake.record = forgetApplied(fake.record);
      fake.duringGet = undefined;
    };
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.applied.map((item) => item.id).join() === "b1");
    assert.deepEqual(ids().sort(), ["b1", "old"]);
    assert.deepEqual(fake.acks, []);
    assert.deepEqual(fake.record?.unacked, [{ id: "b1", status: "applied" }]);
  });

  test("a yes to a held batch given mid-pull is kept, and the next pull applies the batch", async () => {
    const big = post(
      Array.from({ length: 11 }, (_, i) => diaper(`big${i}`, new Date(NOW.getTime() - (i + 1) * 600_000).toISOString())),
    );
    post([feed15("small")]);
    fake.duringCommit = () => {
      assert.ok(fake.record);
      fake.record = confirmBatch(fake.record, big);
      fake.duringCommit = undefined;
    };
    const first = await pull();
    assert.ok(first.kind === "pulled" && first.applied.map((item) => item.id).join() === "small");
    assert.deepEqual(fake.record?.confirmed, [big]);
    assert.deepEqual(fake.record?.held, []);
    const second = await pull();
    assert.ok(second.kind === "pulled" && second.applied.length === 11);
  });
});

describe("Desfazer", () => {
  test("removes what the pull added, acks it as discarded, and it does not come back", async () => {
    fake.state = { ...emptyState(), entries: [diaper("hand", "2026-10-24T08:00:00.000Z")] };
    post([feed15(), openSleep()]);
    await pull();
    assert.equal(fake.state.entries.length, 3);

    assert.equal(await undoApplied(deps(), "acc", ["b1", "s1"]), true);
    assert.deepEqual(ids(), ["hand"]);
    assert.deepEqual(fake.acks, [[{ id: "b1", status: "discarded" }, { id: "s1", status: "discarded" }]]);
    assert.deepEqual(fake.server, []);
    assert.deepEqual(fake.record?.outcomes.map((o) => o.status), ["discarded", "discarded"]);
    const again = await pull();
    assert.ok(again.kind === "pulled" && again.applied.length === 0);
    assert.deepEqual(ids(), ["hand"]);
  });

  test("a failed Save changes nothing", async () => {
    post([feed15()]);
    await pull();
    fake.saveWorks = false;
    assert.equal(await undoApplied(deps(), "acc", ["b1"]), false);
    assert.deepEqual(ids(), ["b1"]);
    assert.deepEqual(fake.acks, []);
    assert.equal(fake.record?.unacked[0].status, "applied");
  });

  test("an unreachable server leaves the discard to be acked on the next pull", async () => {
    post([feed15()]);
    await pull();
    fake.ack = "failed";
    assert.equal(await undoApplied(deps(), "acc", ["b1"]), true);
    assert.deepEqual(ids(), []);
    assert.deepEqual(fake.record?.unacked, [{ id: "b1", status: "discarded" }]);
    fake.ack = "ok";
    await pull();
    assert.deepEqual(fake.acks, [[{ id: "b1", status: "discarded" }]]);
  });
});

describe("Descartar on a held batch", () => {
  test("acks the batch as discarded without touching the log", async () => {
    const big = post(Array.from({ length: 11 }, (_, i) => diaper(`big${i}`, new Date(NOW.getTime() - (i + 1) * 600_000).toISOString())));
    const other = post([feed15()]);
    await pull();
    assert.equal(await discardBatch(deps(), "acc", big), true);
    assert.equal(fake.acks.flat().length, 11);
    assert.ok(fake.acks.flat().every((ack) => ack.status === "discarded"));
    // Only the small batch is left on the server: applied, waiting for the copy.
    assert.deepEqual(fake.server.map((item) => item.batchId), [other]);
    assert.deepEqual(ids(), ["b1"]);
    assert.deepEqual(fake.record?.held, []);
  });

  test("a batch the parent already said yes to is not discarded, whichever tap is queued behind", async () => {
    const big = post(Array.from({ length: 11 }, (_, i) => diaper(`big${i}`, new Date(NOW.getTime() - (i + 1) * 600_000).toISOString())));
    await pull();
    assert.ok(fake.record);
    // Adicionar has written its yes; Descartar was queued behind it (or is mid-GET).
    fake.record = confirmBatch(fake.record, big);
    assert.equal(await discardBatch(deps(), "acc", big), false);
    assert.deepEqual(fake.acks, []);
    assert.equal(fake.server.length, 11);

    // Yes given while Descartar's own GET is out.
    const other = post(Array.from({ length: 11 }, (_, i) => diaper(`two${i}`, new Date(NOW.getTime() - (i + 20) * 600_000).toISOString())));
    await pull();
    fake.duringGet = () => {
      assert.ok(fake.record);
      fake.record = confirmBatch(fake.record, other);
      fake.duringGet = undefined;
    };
    assert.equal(await discardBatch(deps(), "acc", other), false);
    assert.deepEqual(fake.acks, []);
    const outcome = await pull();
    assert.ok(outcome.kind === "pulled" && outcome.applied.length === 11);
    assert.equal(fake.state.entries.length, 22);
  });

  test("the expiries its GET hands over are written down, not lost", async () => {
    const big = post([diaper("d1", "2026-10-24T13:00:00.000Z")]);
    fake.expired = [{ id: "late", heard: "dormiu" }];
    assert.equal(await discardBatch(deps(), "acc", big), true);
    const expired = fake.record?.outcomes.filter((outcome) => outcome.status === "expired");
    assert.deepEqual(expired?.map((outcome) => [outcome.id, outcome.heard]), [["late", "dormiu"]]);
    assert.deepEqual(fake.expiredAcks, ["late"]);
  });

  test("an unreadable server changes nothing", async () => {
    const big = post([diaper("d1", "2026-10-24T13:00:00.000Z")]);
    fake.get = "failed";
    assert.equal(await discardBatch(deps(), "acc", big), false);
    assert.deepEqual(fake.acks, []);
  });
});

describe("a batch the parent said yes to", () => {
  const eleven = () =>
    Array.from({ length: 11 }, (_, i) => diaper(`big${i}`, new Date(NOW.getTime() - (i + 1) * 600_000).toISOString()));

  test("keeps its yes while the server still holds the rows, so a Restore re-adds them without a new prompt", async () => {
    const big = post(eleven());
    await pull();
    assert.ok(fake.record);
    fake.record = confirmBatch(fake.record, big);
    const first = await pull();
    assert.ok(first.kind === "pulled" && first.applied.length === 11);

    // Added and waiting for their ack: a peek (a 409 puts the phone on the choice screen) and
    // another pull both see the batch with nothing left to deal with.
    await pull("peek");
    assert.deepEqual(fake.record?.confirmed, [big]);

    // Restore replaces the log and forgets what was added.
    fake.state = { ...emptyState(), entries: [diaper("old", "2026-10-23T09:00:00.000Z")] };
    assert.ok(fake.record);
    fake.record = forgetApplied(fake.record);
    const again = await pull();
    assert.ok(again.kind === "pulled" && again.applied.length === 11 && again.held.length === 0);
    assert.equal(fake.state.entries.length, 12);
  });

  test("is forgotten once the server no longer has any of its rows", async () => {
    const big = post(eleven());
    await pull();
    assert.ok(fake.record);
    fake.record = confirmBatch(fake.record, big);
    await pull();
    await ackSynced(deps(), "acc", fake.state);
    assert.deepEqual(fake.server, []);
    await pull();
    assert.deepEqual(fake.record?.confirmed, []);
  });
});
