import assert from "node:assert/strict";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { emptyState, DAYBOOK_KEY, loadDaybook } from "../daybook/storage.ts";
import { DaybookProvider, resetDaybookMemoryForTests } from "../daybook/store.tsx";
import type { DaybookState } from "../daybook/types.ts";
import { CloudCopyProvider, CloudCopySection } from "./cloud-copy.tsx";
import { withLock } from "./lock.ts";
import { loadBackupRecord, BACKUP_KEY } from "./record.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "./snapshot.ts";
import { newRecord } from "./link.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The cloud copy hook and its Conta group, with the network and the server actions faked.

const actions = vi.hoisted(() => ({
  signOutAction: vi.fn<() => Promise<void>>(),
  deleteAccountAction: vi.fn<() => Promise<{ ok: boolean }>>(),
}));
vi.mock("./actions.ts", () => ({
  requestSignInLink: async () => ({ ok: true }),
  signOutAction: actions.signOutAction,
  deleteAccountAction: actions.deleteAccountAction,
}));

const BACKUP_LOCK = "naptap.daybook.backup";
const entry = (id: string): DaybookState["entries"][number] => ({
  id,
  kind: "diaper",
  at: "2026-10-20T08:00:00.000Z",
  condition: "wet",
  note: "",
});
const cloudLog: DaybookState = { ...emptyState(), entries: [entry("cloud")] };
const phoneLog: DaybookState = { ...emptyState(), entries: [entry("phone")] };

let root: Root | null;
let container: HTMLDivElement;
let backupStatus: number;
let sessionCalls: number;
let backupGets: number;

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function saveLog(state: DaybookState) {
  localStorage.setItem(DAYBOOK_KEY, JSON.stringify({ ...state, version: 1 }));
}

beforeEach(() => {
  localStorage.clear();
  resetDaybookMemoryForTests();
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  backupStatus = 200;
  sessionCalls = 0;
  backupGets = 0;
  actions.signOutAction.mockReset().mockResolvedValue(undefined);
  actions.deleteAccountAction.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      if (input === "/api/session") {
        sessionCalls += 1;
        return respond({ signedIn: true, accountId: "acc", email: "a@b.co" });
      }
      if (input === "/api/backup") {
        backupGets += 1;
        if (backupStatus !== 200) return respond({}, backupStatus);
        return respond({
          version: 3,
          hash: hashState(cloudLog),
          body: snapshotJson(snapshotOf(cloudLog)),
          summary: summarizeSnapshot(snapshotOf(cloudLog)),
        });
      }
      return respond({}, 404);
    }),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  window.confirm = () => true;
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const settle = async () => {
  for (let i = 0; i < 10; i += 1) await act(async () => void (await Promise.resolve()));
};

async function mount() {
  await act(async () => {
    root?.render(
      <DaybookProvider>
        <CloudCopyProvider>
          <CloudCopySection />
        </CloudCopyProvider>
      </DaybookProvider>,
    );
  });
  await settle();
}

const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as HTMLButtonElement;

function holdBackupLock(writeWhenReleased?: string) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const holding = withLock(BACKUP_LOCK, async () => {
    await gate;
    if (writeWhenReleased) localStorage.setItem(BACKUP_KEY, writeWhenReleased);
  });
  return { release, holding };
}

// What an upload in another tab writes when its PUT comes back 409 after the lock was taken.
const staleRecord = JSON.stringify({ v: 1, ...newRecord("acc", null, 1) });

test("sign-in, and the cloud copy cannot be read: not 'loading' forever, and the parent can try again", async () => {
  backupStatus = 500;
  await mount();
  assert.ok(container.textContent?.includes("Sem ligação à cópia na nuvem"));
  assert.ok(button("Tentar outra vez"));
  // Not stuck: the parent can still leave.
  assert.ok(button("Sair"));

  backupStatus = 404;
  await act(async () => button("Tentar outra vez").click());
  await settle();
  // Nothing on the phone and nothing on the server: linked at once.
  assert.equal(loadBackupRecord()?.accountId, "acc");
  assert.ok(!container.textContent?.includes("Sem ligação à cópia na nuvem"));
});

test("the plan is tried again when the app comes back to the foreground", async () => {
  backupStatus = 500;
  await mount();
  const before = backupGets;
  backupStatus = 404;
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  await settle();
  assert.ok(backupGets > before);
  assert.equal(loadBackupRecord()?.accountId, "acc");
});

test("sign-in, and the cloud copy answers 401: the session is looked at again, without a loop", async () => {
  backupStatus = 401;
  await mount();
  const calls = sessionCalls;
  assert.ok(calls >= 2, "who is signed in was asked again");
  await settle();
  assert.equal(sessionCalls, calls, "and only once");
  assert.ok(button("Tentar outra vez"));
});

test("Restore writes the record under the backup lock, after an upload that was in flight", async () => {
  await mount();
  const other = holdBackupLock(staleRecord);
  await act(async () => button("Restaurar").click());
  await settle();
  assert.deepEqual(loadDaybook().state.entries, []);
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);

  other.release();
  await other.holding;
  await settle();
  // The other tab's late write went first; the restore is the last word.
  assert.equal(loadBackupRecord()?.version, 3);
  assert.deepEqual(loadDaybook().state.entries.map((e) => e.id), ["cloud"]);
});

test("Keep this phone's log writes the record under the backup lock", async () => {
  saveLog(phoneLog);
  await mount();
  assert.ok(button("Manter o diário deste telemóvel"));
  const other = holdBackupLock(staleRecord);
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);

  other.release();
  await other.holding;
  await settle();
  assert.equal(loadBackupRecord()?.version, 3);
});

test("Copy writes the record under the backup lock", async () => {
  backupStatus = 404;
  saveLog(phoneLog);
  await mount();
  const other = holdBackupLock();
  await act(async () => button("Copiar").click());
  await settle();
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);
  other.release();
  await other.holding;
  await settle();
  assert.equal(loadBackupRecord()?.accountId, "acc");
});

test("Start empty after another tab already linked the phone keeps the log", async () => {
  backupStatus = 404;
  saveLog(phoneLog);
  await mount();
  const other = holdBackupLock();
  await act(async () => button("Começar vazio").click());
  await settle();
  // Another tab answers Copy while this tab's tap waits for the lock.
  localStorage.setItem(BACKUP_KEY, JSON.stringify({ v: 1, ...newRecord("acc", phoneLog, 1) }));
  other.release();
  await other.holding;
  await settle();
  assert.deepEqual(loadDaybook().state.entries.map((e) => e.id), ["phone"]);
});

test("a sign-out that fails says so, and the button works again", async () => {
  await mount();
  actions.signOutAction.mockRejectedValueOnce(new Error("Failed to find Server Action"));
  await act(async () => button("Sair").click());
  await settle();
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("Não foi possível sair"));
  assert.equal(button("Sair").disabled, false);

  // The next attempt clears the notice at once, before anything else happens.
  actions.signOutAction.mockResolvedValueOnce(undefined);
  await act(async () => button("Sair").click());
  await settle();
  assert.ok(!container.textContent?.includes("Não foi possível sair"));
});

test("a second tap on Sair while the first is out sends one sign-out", async () => {
  await mount();
  let finish: () => void = () => undefined;
  actions.signOutAction.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
  await act(async () => button("Sair").click());
  assert.equal(button("Sair").disabled, true);
  await act(async () => button("Sair").click());
  assert.equal(actions.signOutAction.mock.calls.length, 1);
  await act(async () => finish());
  await settle();
  assert.equal(button("Sair")?.disabled ?? false, false);
});
