import assert from "node:assert/strict";
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { CloudCopyProvider, CloudCopySection } from "../backup/cloud-copy.tsx";
import { BACKUP_KEY } from "../backup/record.ts";
import { LogProvider, resetLogMemoryForTests } from "@/naptap/storage/store.tsx";
import { LOG_KEY, loadLog } from "@/naptap/storage/storage.ts";
import { AssistantInboxProvider } from "./assistant-inbox.tsx";
import { INBOX_KEY, loadInboxRecord } from "./record.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The whole phone side with the network faked: sign in, link, pull, apply through the
// real commit path, then ack only once the cloud copy holds the rows.

type Calls = { acks: unknown[]; puts: number };
const keyActions = vi.hoisted(() => ({
  create: vi.fn(async () => ({ ok: true as const, key: "KEY-SHOWN-ONCE" })),
  revoke: vi.fn(async () => ({ ok: true })),
}));
vi.mock("./actions.ts", () => ({
  createAssistantKeyAction: keyActions.create,
  revokeAssistantKeyAction: keyActions.revoke,
}));

let assistantKey: { createdAt: string } | null;
let signedIn: boolean;
// While set, a PUT /api/backup is held until it resolves: the copy has not answered yet.
let putGate: Promise<void> | null;
let releasePut: () => void = () => undefined;
function holdPuts() {
  putGate = new Promise<void>((resolve) => (releasePut = resolve));
  return () => releasePut();
}
let calls: Calls;
let pending: Record<string, unknown>[];
let root: Root | null;
let container: HTMLDivElement;

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

// One clock reading, so "now" is the same instant wherever a fixture says it: a feed's end and
// its last run's end must be equal, and two readings a millisecond apart are not.
// The clock is pinned to midday (only Date; timers stay real): fixtures 15 and 30 minutes back
// would otherwise land on yesterday whenever the suite runs just after midnight.
vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(new Date(2026, 9, 29, 12, 0, 0));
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
  resetLogMemoryForTests();
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "1");
  assistantKey = null;
  signedIn = true;
  keyActions.create.mockClear();
  keyActions.revoke.mockClear();
  calls = { acks: [], puts: 0 };
  putGate = null;
  pending = [];
  let version = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      if (input === "/api/session") {
        if (!signedIn) return respond({ signedIn: false });
        return respond({ signedIn: true, accountId: "acc", email: "a@b.co", assistantKey });
      }
      if (input === "/api/backup" && init?.method === "PUT") {
        calls.puts += 1;
        if (putGate) await putGate;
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
  // A held upload holds the backup lock: let it go, or the next test waits on it.
  releasePut();
  await act(async () => root?.unmount());
  container.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// Conta can be left and come back while the provider above it stays up.
const conta: { show: (visible: boolean) => void } = { show: () => undefined };
function Conta() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    conta.show = setVisible;
  }, []);
  return visible ? <CloudCopySection /> : null;
}

async function mount() {
  await act(async () => {
    root?.render(
      <LogProvider>
        <CloudCopyProvider>
          <AssistantInboxProvider>
            <Conta />
          </AssistantInboxProvider>
        </CloudCopyProvider>
      </LogProvider>,
    );
  });
  // Session, link, pull and apply are a few awaited steps.
  for (let i = 0; i < 8; i += 1) await act(async () => void (await Promise.resolve()));
}

const entriesNow = () => loadLog().state.entries;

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
  const answer = holdPuts();
  await mount();
  await settle();

  assert.deepEqual(entriesNow().map((entry) => entry.id).sort(), ["b1", "s1"]);
  // The rows are in the log and the upload went out at once, but the copy has not answered:
  // nothing is acked.
  assert.equal(calls.puts, 1);
  assert.deepEqual(calls.acks, []);
  assert.equal(loadInboxRecord()?.unacked.length, 2);

  // The upload is answered 200, and the acks go.
  answer();
  await settle();
  assert.equal(calls.puts, 1);
  // Rows posted together land by when they happened: the sleep began before the feed.
  assert.deepEqual(calls.acks.flat(), [
    { id: "s1", status: "applied" },
    { id: "b1", status: "applied" },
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
    LOG_KEY,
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
  localStorage.setItem(LOG_KEY, "{not json");
  pending = [item("b1", { kind: "diaper", at: new Date().toISOString(), condition: "wet" })];
  await mount();
  assert.deepEqual(calls.acks, []);
  assert.deepEqual(loadInboxRecord()?.unacked, [{ id: "b1", status: "applied" }]);
});

const text = () => container.textContent ?? "";
const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as HTMLButtonElement;
const settle = async () => {
  for (let i = 0; i < 8; i += 1) await act(async () => void (await Promise.resolve()));
};

test("the toast names what landed, and Desfazer removes it and acks it as discarded", async () => {
  pending = [item("s1", { kind: "sleep", startedAt: minutesAgo(60), endedAt: null })];
  // The copy has not answered yet, so the row is not acked as applied before the tap.
  holdPuts();
  await mount();
  const toast = container.ownerDocument.querySelector('[data-testid="assistant-toast"]');
  assert.ok(toast, "a toast follows a pull that applied something");
  assert.match(toast.textContent ?? "", /^Sono, \d\d:\d\d–…Desfazer$/);
  assert.equal(entriesNow().length, 1);

  const undo = [...toast.querySelectorAll("button")].find((b) => b.textContent === "Desfazer") as HTMLButtonElement;
  await act(async () => undo.click());
  await settle();
  assert.deepEqual(entriesNow(), []);
  assert.deepEqual(calls.acks.flat(), [{ id: "s1", status: "discarded" }]);
  assert.ok(container.ownerDocument.querySelector('[data-testid="assistant-toast"]') === null);
  assert.match(text(), /Desfeita/);
});

test("Desfazer after the copy already holds the row still removes it for good", async () => {
  pending = [item("s1", { kind: "sleep", startedAt: minutesAgo(60), endedAt: null })];
  await mount();
  await settle();
  // Uploads go at once, so the copy can hold the row, and the server forget it, before the tap.
  assert.deepEqual(calls.acks.flat(), [{ id: "s1", status: "applied" }]);
  const puts = calls.puts;

  const toast = container.ownerDocument.querySelector('[data-testid="assistant-toast"]');
  const undo = [...(toast?.querySelectorAll("button") ?? [])].find((b) => b.textContent === "Desfazer") as HTMLButtonElement;
  await act(async () => undo.click());
  await settle();
  // Uploads start on the next turn of the event loop.
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
  await settle();
  assert.deepEqual(entriesNow(), []);
  // The removal is uploaded too, and the item cannot come back: the server holds a tombstone.
  assert.ok(calls.puts > puts);
  assert.deepEqual(pending, []);
  assert.match(text(), /Desfeita/);
});

test("a pull that only skipped says nothing was added, and why, with no Desfazer", async () => {
  pending = [
    item("b1", {
      kind: "breast",
      startedAt: minutesAgo(15),
      endedAt: minutesAgo(0),
      runs: [{ side: "left", startedAt: minutesAgo(15), endedAt: minutesAgo(0) }],
    }),
  ];
  // A phone that is already linked to the account, with a feed left running.
  localStorage.setItem(BACKUP_KEY, JSON.stringify({ v: 1, accountId: "acc", version: 1, uploadedHash: null, pending: null, uploadedAt: null }));
  localStorage.setItem(
    LOG_KEY,
    JSON.stringify({
      version: 1,
      locale: "pt",
      skyTheme: "auto",
      baby: { name: "", birthDate: null },
      eventTypes: [],
      entries: [
        {
          id: "hand",
          kind: "breast",
          startedAt: minutesAgo(30),
          endedAt: null,
          runs: [{ side: "right", startedAt: minutesAgo(30), endedAt: null }],
          note: "",
        },
      ],
    }),
  );
  await mount();
  const toast = container.ownerDocument.querySelector('[data-testid="assistant-toast"]');
  assert.equal(toast?.textContent, "Nada foi adicionado: já há uma amamentação a decorrer");
  assert.deepEqual(entriesNow().map((entry) => entry.id), ["hand"]);
  assert.deepEqual(calls.acks.flat(), [{ id: "b1", status: "skipped" }]);
  assert.match(text(), /Não adicionada · Amamentação, \d\d:\d\d–\d\d:\d\d · já há uma amamentação a decorrer/);
});

test("Conta: create a key, see it once, then only that a key exists, with Revogar", async () => {
  await mount();
  assert.match(text(), /Criar chave do assistente/);
  assistantKey = { createdAt: new Date().toISOString() };
  await act(async () => button("Criar chave do assistente").click());
  await settle();
  assert.equal(container.querySelector('[data-testid="assistant-key"]')?.textContent, "KEY-SHOWN-ONCE");
  assert.match(text(), /não volta a aparecer/);

  await act(async () => button("Já guardei a chave").click());
  await settle();
  assert.ok(container.querySelector('[data-testid="assistant-key"]') === null);
  assert.ok(!text().includes("KEY-SHOWN-ONCE"));
  assert.match(text(), /O assistente tem uma chave, criada a/);

  vi.stubGlobal("confirm", vi.fn(() => true));
  window.confirm = vi.fn(() => true);
  assistantKey = null;
  await act(async () => button("Revogar").click());
  await settle();
  assert.equal(keyActions.revoke.mock.calls.length, 1);
  assert.match(text(), /Criar chave do assistente/);
});

test("Conta: a failed key action says so and changes nothing", async () => {
  keyActions.create.mockResolvedValueOnce({ ok: false } as never);
  await mount();
  await act(async () => button("Criar chave do assistente").click());
  await settle();
  assert.match(text(), /Não foi possível/);
  assert.ok(container.querySelector('[data-testid="assistant-key"]') === null);
});

test("Conta: items waiting for a phone that is not linked yet are said so", async () => {
  localStorage.setItem(
    LOG_KEY,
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
  assert.match(container.querySelector('[data-testid="assistant-waiting"]')?.textContent ?? "", /1 entrada do assistente à espera/);
});

test("Conta: more than ten in one POST waits for a yes; a later two-item POST does not", async () => {
  const at = (i: number) => new Date(Date.now() - (i + 1) * 20 * 60_000).toISOString();
  pending = Array.from({ length: 11 }, (_, i) => item(`big${i}`, { kind: "diaper", at: at(i), condition: "wet" }, "big"));
  await mount();
  assert.deepEqual(entriesNow(), []);
  assert.match(container.querySelector('[data-testid="assistant-batch"]')?.textContent ?? "", /Adicionar 11 entradas do assistente\?/);

  pending.push(item("small1", { kind: "health", at: at(20), title: "Febre" }, "small"));
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
  await settle();
  assert.deepEqual(entriesNow().map((entry) => entry.id), ["small1"]);

  await act(async () => button("Adicionar").click());
  await settle();
  assert.equal(entriesNow().length, 12);
  assert.ok(container.querySelector('[data-testid="assistant-batch"]') === null);
});

test("Conta: Descartar on a held batch acks it as discarded and adds nothing", async () => {
  const at = (i: number) => new Date(Date.now() - (i + 1) * 20 * 60_000).toISOString();
  pending = Array.from({ length: 11 }, (_, i) => item(`big${i}`, { kind: "diaper", at: at(i), condition: "wet" }, "big"));
  await mount();
  await act(async () => button("Descartar").click());
  await settle();
  assert.deepEqual(entriesNow(), []);
  assert.equal(calls.acks.flat().length, 11);
  assert.ok(calls.acks.flat().every((ack) => (ack as { status: string }).status === "discarded"));
  assert.ok(container.querySelector('[data-testid="assistant-batch"]') === null);
});

test("Conta: leaving Conta before saving the key does not lose it", async () => {
  await mount();
  await act(async () => button("Criar chave do assistente").click());
  await settle();
  assert.equal(container.querySelector('[data-testid="assistant-key"]')?.textContent, "KEY-SHOWN-ONCE");

  await act(async () => conta.show(false));
  assert.ok(container.querySelector('[data-testid="assistant-key"]') === null);
  await act(async () => conta.show(true));
  await settle();
  assert.equal(container.querySelector('[data-testid="assistant-key"]')?.textContent, "KEY-SHOWN-ONCE");

  await act(async () => button("Já guardei a chave").click());
  await act(async () => conta.show(false));
  await act(async () => conta.show(true));
  await settle();
  assert.ok(container.querySelector('[data-testid="assistant-key"]') === null);
});

test("Conta: right after saving the key, making another one still asks first", async () => {
  // The session has not caught up (it still says no key), as in the moment after the tap.
  await mount();
  await act(async () => button("Criar chave do assistente").click());
  await settle();
  await act(async () => button("Já guardei a chave").click());
  assert.equal(keyActions.create.mock.calls.length, 1);
  // Even after leaving Conta and coming back before the session catches up.
  await act(async () => conta.show(false));
  await act(async () => conta.show(true));
  await settle();
  assert.ok(!text().includes("Criar chave do assistente"));

  const confirm = vi.fn(() => false);
  window.confirm = confirm;
  await act(async () => button("Criar nova chave").click());
  await settle();
  assert.equal(confirm.mock.calls.length, 1);
  assert.equal(keyActions.create.mock.calls.length, 1);
});

test("Desfazer clears the toast it was tapped on, not a newer one a pull put up meanwhile", async () => {
  pending = [item("s1", { kind: "sleep", startedAt: minutesAgo(60), endedAt: null })];
  await mount();
  const toast = () => container.ownerDocument.querySelector('[data-testid="assistant-toast"]');
  assert.match(toast()?.textContent ?? "", /Sono/);
  const undo = [...(toast()?.querySelectorAll("button") ?? [])].find((b) => b.textContent === "Desfazer") as HTMLButtonElement;

  // The app comes back to the foreground and a pull starts first; Desfazer then waits for it.
  pending.push(item("d1", { kind: "diaper", at: minutesAgo(5), condition: "wet" }, "batch-2"));
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    undo.click();
  });
  await settle();
  // The sleep is undone; the diaper the pull added has its own toast, with its own Desfazer.
  assert.deepEqual(entriesNow().map((entry) => entry.id), ["d1"]);
  assert.match(toast()?.textContent ?? "", /Fralda/);
  assert.ok(toast()?.textContent?.includes("Desfazer"));
});

test("Conta: leaving while the key is being made, and coming back, does not allow a second call", async () => {
  let release: (value: { ok: true; key: string }) => void = () => undefined;
  keyActions.create.mockImplementationOnce(
    () => new Promise<{ ok: true; key: string }>((resolve) => (release = resolve)),
  );
  await mount();
  await act(async () => button("Criar chave do assistente").click());
  assert.equal(keyActions.create.mock.calls.length, 1);

  await act(async () => conta.show(false));
  await act(async () => conta.show(true));
  await settle();
  // The call is still out: the button is off, and a tap makes no second key.
  assert.equal(button("Criar chave do assistente").disabled, true);
  await act(async () => button("Criar chave do assistente").click());
  assert.equal(keyActions.create.mock.calls.length, 1);

  await act(async () => release({ ok: true, key: "FIRST-KEY" }));
  await settle();
  assert.equal(container.querySelector('[data-testid="assistant-key"]')?.textContent, "FIRST-KEY");
});

test("Conta: a failed key call offers Tentar outra vez, kept across leaving Conta, which makes the same call", async () => {
  keyActions.create.mockResolvedValueOnce({ ok: false } as never);
  await mount();
  await act(async () => button("Criar chave do assistente").click());
  await settle();
  assert.match(text(), /Não foi possível/);

  // The failure lives in the inbox state: leaving Conta and coming back still says it.
  await act(async () => conta.show(false));
  await act(async () => conta.show(true));
  await settle();
  assert.match(text(), /Não foi possível/);

  // The retry is the call the parent already asked for: it does not ask again.
  const ask = vi.fn(() => false);
  window.confirm = ask;
  await act(async () => button("Tentar outra vez").click());
  await settle();
  assert.equal(keyActions.create.mock.calls.length, 2);
  assert.equal(ask.mock.calls.length, 0);
  assert.equal(container.querySelector('[data-testid="assistant-key"]')?.textContent, "KEY-SHOWN-ONCE");
  assert.ok(!text().includes("Não foi possível"));
  assert.equal(button("Tentar outra vez"), undefined);
});

test("Conta: a failed revoke retries the revoke, not a new key", async () => {
  assistantKey = { createdAt: new Date().toISOString() };
  keyActions.revoke.mockResolvedValueOnce({ ok: false });
  window.confirm = vi.fn(() => true);
  await mount();
  await act(async () => button("Revogar").click());
  await settle();
  assert.match(text(), /Não foi possível/);

  assistantKey = null;
  await act(async () => button("Tentar outra vez").click());
  await settle();
  assert.equal(keyActions.revoke.mock.calls.length, 2);
  assert.equal(keyActions.create.mock.calls.length, 0);
  assert.match(text(), /Criar chave do assistente/);
  assert.ok(!text().includes("Não foi possível"));
});

test("Conta: while a key call is out, no failure shows and the buttons are off; a rejected call settles to the failure", async () => {
  let reject: (error: Error) => void = () => undefined;
  keyActions.create.mockImplementationOnce(
    () => new Promise<never>((_, fail) => (reject = fail)),
  );
  await mount();
  await act(async () => button("Criar chave do assistente").click());
  assert.equal(button("Criar chave do assistente").disabled, true);
  assert.ok(!text().includes("Não foi possível"));

  await act(async () => reject(new Error("offline")));
  await settle();
  assert.equal(button("Criar chave do assistente").disabled, false);
  assert.match(text(), /Não foi possível/);
  assert.ok(button("Tentar outra vez"));
});

test("Conta: a key call that failed before a sign-out is not said after signing in again", async () => {
  keyActions.create.mockResolvedValueOnce({ ok: false } as never);
  await mount();
  await act(async () => button("Criar chave do assistente").click());
  await settle();
  assert.match(text(), /Não foi possível/);

  // Another tab signs out, then in again to the same account: this tab reads the session each time.
  const unlinked = () =>
    window.dispatchEvent(new StorageEvent("storage", { key: BACKUP_KEY, newValue: null }));
  signedIn = false;
  await act(async () => unlinked());
  await settle();
  signedIn = true;
  await act(async () => unlinked());
  await settle();
  assert.match(text(), /Criar chave do assistente/);
  assert.ok(!text().includes("Não foi possível"));
  assert.equal(button("Tentar outra vez"), undefined);
});

test("Conta: a key call still out across a sign-out and back keeps the buttons off until it settles", async () => {
  let answer: (value: { ok: true; key: string }) => void = () => undefined;
  keyActions.create.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await mount();
  await act(async () => button("Criar chave do assistente").click());

  const unlinked = () =>
    window.dispatchEvent(new StorageEvent("storage", { key: BACKUP_KEY, newValue: null }));
  signedIn = false;
  await act(async () => unlinked());
  await settle();
  signedIn = true;
  await act(async () => unlinked());
  await settle();
  assert.equal(button("Criar chave do assistente").disabled, true);

  await act(async () => answer({ ok: true, key: "LATE-KEY" }));
  await settle();
  assert.equal(button("Criar chave do assistente")?.disabled ?? false, false);
  assert.equal(keyActions.create.mock.calls.length, 1);
});
