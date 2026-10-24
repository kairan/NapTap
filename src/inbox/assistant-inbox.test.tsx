import assert from "node:assert/strict";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { CloudCopyProvider } from "../backup/cloud-copy.tsx";
import { BACKUP_KEY } from "../backup/record.ts";
import { DaybookProvider, resetDaybookMemoryForTests } from "../daybook/store.tsx";
import { DAYBOOK_KEY, loadDaybook } from "../daybook/storage.ts";
import { AssistantInboxProvider } from "./assistant-inbox.tsx";
import { INBOX_KEY, loadInboxRecord } from "./record.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The whole phone side with the network faked: sign in, link, pull, apply through the
// real commit path, then ack only once the cloud copy holds the rows.

type Calls = { acks: unknown[]; puts: number };
let calls: Calls;
let pending: Record<string, unknown>[];
let root: Root | null;
let container: HTMLDivElement;

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

// One clock reading, so "now" is the same instant wherever a fixture says it: a feed's end and
// its last run's end must be equal, and two readings a millisecond apart are not.
const BASE = Date.now();
const minutesAgo = (n: number) => new Date(BASE - n * 60_000).toISOString();

const item = (id: string, entry: Record<string, unknown>, batchId = "batch-1") => ({
  id,
  batchId,
  entry: { id, ...entry },
  heard: "mamou 15 minutos",
  createdAt: new Date().toISOString(),
});

beforeEach(() => {
  localStorage.clear();
  resetDaybookMemoryForTests();
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "1");
  calls = { acks: [], puts: 0 };
  pending = [];
  let version = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      if (input === "/api/session") {
        return respond({ signedIn: true, accountId: "acc", email: "a@b.co", assistantKey: null });
      }
      if (input === "/api/backup" && init?.method === "PUT") {
        calls.puts += 1;
        version += 1;
        return respond({ version });
      }
      if (input === "/api/backup") return respond({}, 404);
      if (input === "/api/inbox") return respond({ items: pending, expired: [] });
      if (input === "/api/inbox/ack") {
        const { acks } = JSON.parse(String(init?.body)) as { acks: { id: string }[] };
        calls.acks.push(acks);
        const gone = new Set(acks.map((ack) => ack.id));
        pending = pending.filter((row) => !gone.has(row.id as string));
        return respond({ acked: acks.length });
      }
      return respond({}, 404);
    }),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function mount() {
  await act(async () => {
    root?.render(
      <DaybookProvider>
        <CloudCopyProvider>
          <AssistantInboxProvider>
            <p>app</p>
          </AssistantInboxProvider>
        </CloudCopyProvider>
      </DaybookProvider>,
    );
  });
  // Session, link, pull and apply are a few awaited steps.
  for (let i = 0; i < 8; i += 1) await act(async () => void (await Promise.resolve()));
}

const entriesNow = () => loadDaybook().state.entries;

test("a linked phone applies what the assistant queued, then acks it once the copy holds it", async () => {
  pending = [
    item("b1", {
      kind: "breast",
      startedAt: minutesAgo(15),
      endedAt: minutesAgo(0),
      runs: [{ side: "left", startedAt: minutesAgo(15), endedAt: minutesAgo(0) }],
    }),
    item("s1", { kind: "sleep", startedAt: minutesAgo(60), endedAt: null }),
  ];
  await mount();

  assert.deepEqual(entriesNow().map((entry) => entry.id).sort(), ["b1", "s1"]);
  // The rows are in the log, but the copy does not hold them yet: nothing is acked.
  assert.equal(calls.puts, 0);
  assert.deepEqual(calls.acks, []);
  assert.equal(loadInboxRecord()?.unacked.length, 2);

  // The app comes back to the foreground: the upload runs, is answered 200, and the acks go.
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  for (let i = 0; i < 8; i += 1) await act(async () => void (await Promise.resolve()));
  assert.equal(calls.puts, 1);
  assert.deepEqual(calls.acks.flat(), [
    { id: "b1", status: "applied" },
    { id: "s1", status: "applied" },
  ]);
  assert.deepEqual(pending, []);
  assert.deepEqual(loadInboxRecord()?.unacked, []);
  assert.equal(loadInboxRecord()?.outcomes.filter((outcome) => outcome.status === "applied").length, 2);
});

test("with the inbox flag off nothing is pulled and no key is written", async () => {
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "");
  pending = [item("d1", { kind: "diaper", at: new Date().toISOString(), condition: "wet" })];
  await mount();
  assert.deepEqual(entriesNow(), []);
  assert.ok(localStorage.getItem(INBOX_KEY) === null);
  const fetched = vi.mocked(fetch).mock.calls.map((call) => call[0]);
  assert.ok(!fetched.includes("/api/inbox"));
});

test("a signed-in phone that is not linked looks but does not apply", async () => {
  // A phone with a log and a cloud copy that differs: the parent must choose first.
  localStorage.setItem(
    DAYBOOK_KEY,
    JSON.stringify({
      version: 1,
      locale: "pt",
      skyTheme: "auto",
      baby: { name: "", birthDate: null },
      eventTypes: [],
      entries: [{ id: "hand", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" }],
    }),
  );
  pending = [item("d1", { kind: "diaper", at: new Date().toISOString(), condition: "dirty" })];
  await mount();
  assert.deepEqual(entriesNow().map((entry) => entry.id), ["hand"]);
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);
  assert.equal(loadInboxRecord()?.waiting, 1);
  assert.deepEqual(calls.acks, []);
});

test("a saved log that could not be read is not mistaken for the parent deleting rows", async () => {
  // The phone applied a row, then the saved log became unreadable: the provider replaces it with
  // an empty one before any effect runs. The row must not be acked as discarded.
  localStorage.setItem(BACKUP_KEY, JSON.stringify({ v: 1, accountId: "acc", version: 1, uploadedHash: null, pending: null, uploadedAt: null }));
  localStorage.setItem(INBOX_KEY, JSON.stringify({ v: 1, accountId: "acc", unacked: [{ id: "b1", status: "applied" }], outcomes: [], held: [], confirmed: [], waiting: 0, lastPullAt: null }));
  localStorage.setItem(DAYBOOK_KEY, "{not json");
  pending = [item("b1", { kind: "diaper", at: new Date().toISOString(), condition: "wet" })];
  await mount();
  assert.deepEqual(calls.acks, []);
  assert.deepEqual(loadInboxRecord()?.unacked, [{ id: "b1", status: "applied" }]);
});
