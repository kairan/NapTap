import assert from "node:assert/strict";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { emptyState, LOG_KEY, loadLog } from "@/naptap/storage/storage.ts";
import { LogProvider, resetLogMemoryForTests } from "@/naptap/storage/store.tsx";
import type { LogState } from "@/naptap/domain/types.ts";
import { CloudCopyProvider, CloudCopySection } from "./cloud-copy.tsx";
import { withLock } from "./lock.ts";
import { loadBackupRecord, BACKUP_KEY } from "./record.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "./snapshot.ts";
import { newRecord } from "./link.ts";
import { t } from "@/naptap/i18n.ts";
import { MOVED_KEYS } from "@/naptap/storage/legacy-keys.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The cloud copy hook and its Conta group, with the network and the server actions faked.

const actions = vi.hoisted(() => ({
  signOutAction: vi.fn<() => Promise<void>>(),
  deleteAccountAction: vi.fn<() => Promise<{ ok: boolean }>>(),
}));
vi.mock("./actions.ts", () => ({
  requestSignInCode: async () => ({ ok: true }),
  verifySignInCode: async () => ({ ok: true }),
  signOutAction: actions.signOutAction,
  deleteAccountAction: actions.deleteAccountAction,
}));

const BACKUP_LOCK = "naptap.backup";
const INBOX_LOCK = "naptap.inbox";
const entry = (id: string): LogState["entries"][number] => ({
  id,
  kind: "diaper",
  at: "2026-10-20T08:00:00.000Z",
  condition: "wet",
  note: "",
});
const cloudLog: LogState = { ...emptyState(), entries: [entry("cloud")] };
const phoneLog: LogState = { ...emptyState(), entries: [entry("phone")] };

let root: Root | null;
let container: HTMLDivElement;
let backupStatus: number;
let sessionCalls: number;
let backupGets: number;
let sessionAccount: string;
let sessionEmail: string;
let putConflicts: boolean;
// What GET /api/backup holds; a test moves it as another phone's upload would.
let serverVersion: number;
let serverLog: LogState;
// When set, GET /api/backup answers this body (one the phone cannot read, say).
let backupBody: string | null;
// When set, GET /api/session waits for it; with sessionDown, it then answers 503.
let sessionGate: Promise<void> | null;
let sessionDown: boolean;

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function storeLog(state: LogState) {
  localStorage.setItem(LOG_KEY, JSON.stringify({ ...state, version: 1 }));
}

beforeEach(() => {
  localStorage.clear();
  resetLogMemoryForTests();
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  backupStatus = 200;
  sessionCalls = 0;
  backupGets = 0;
  sessionAccount = "acc";
  sessionEmail = "a@b.co";
  putConflicts = false;
  serverVersion = 3;
  serverLog = cloudLog;
  backupBody = null;
  sessionGate = null;
  sessionDown = false;
  actions.signOutAction.mockReset().mockResolvedValue(undefined);
  actions.deleteAccountAction.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      if (input === "/api/session") {
        sessionCalls += 1;
        if (sessionGate) await sessionGate;
        if (sessionDown) return respond({}, 503);
        return respond({ signedIn: true, accountId: sessionAccount, email: sessionEmail });
      }
      if (input === "/api/backup" && init?.method === "PUT" && putConflicts) {
        return respond(
          { version: 3, hash: hashState(cloudLog), summary: summarizeSnapshot(snapshotOf(cloudLog)) },
          409,
        );
      }
      if (input === "/api/backup") {
        backupGets += 1;
        if (backupStatus !== 200) return respond({}, backupStatus);
        return respond({
          version: serverVersion,
          hash: hashState(serverLog),
          body: backupBody ?? snapshotJson(snapshotOf(serverLog)),
          summary: summarizeSnapshot(snapshotOf(serverLog)),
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
      <LogProvider>
        <CloudCopyProvider>
          <CloudCopySection />
        </CloudCopyProvider>
      </LogProvider>,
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

// What another tab writes when it answers first: linked to this account, or to another one it
// just signed into.
const linkedHere = JSON.stringify({ v: 1, ...newRecord("acc", phoneLog, 1) });
const linkedElsewhere = JSON.stringify({ v: 1, ...newRecord("other-acc", phoneLog, 7) });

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

test("while the session is out the group waits quietly; when it cannot be read, Tentar outra vez reads it again", async () => {
  let answer: () => void = () => undefined;
  sessionGate = new Promise<void>((resolve) => (answer = resolve));
  sessionDown = true;
  await mount();
  // Loading: the hint, with no failure and nothing to tap yet.
  assert.ok(container.textContent?.includes(t("pt", "cloud.hint")));
  assert.ok(!container.textContent?.includes("Sem ligação à cópia na nuvem"));
  assert.equal(button("Tentar outra vez"), undefined);

  sessionGate = null;
  await act(async () => answer());
  await settle();
  // Failed: said, with the retry, and no account to leave since nobody is known to be signed in.
  assert.ok(container.textContent?.includes("Sem ligação à cópia na nuvem"));
  assert.equal(button("Sair"), undefined);
  const calls = sessionCalls;

  sessionDown = false;
  backupStatus = 404;
  await act(async () => button("Tentar outra vez").click());
  await settle();
  assert.equal(sessionCalls, calls + 1);
  assert.ok(!container.textContent?.includes("Sem ligação à cópia na nuvem"));
  assert.equal(loadBackupRecord()?.accountId, "acc");
  assert.ok(button("Sair"));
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

test("an empty phone restores the cloud copy by itself, once an upload in flight lets go of the lock", async () => {
  const other = holdBackupLock();
  await mount();
  assert.deepEqual(loadLog().state.entries, []);
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);

  other.release();
  await other.holding;
  await settle();
  assert.equal(loadBackupRecord()?.version, 3);
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["cloud"]);
  assert.ok(button("Restaurar") === undefined, "nothing to answer");
  assert.ok(container.textContent?.includes("Diário restaurado da cópia na nuvem."));
});

test("an empty phone that another tab linked meanwhile restores nothing", async () => {
  const other = holdBackupLock(linkedHere);
  await mount();
  other.release();
  await other.holding;
  await settle();
  assert.deepEqual(loadLog().state.entries, []);
  assert.equal(localStorage.getItem(BACKUP_KEY), linkedHere);
  assert.ok(!container.textContent?.includes("Diário restaurado"));
});

test("a log made while the copy was on its way is not replaced: it becomes the choice", async () => {
  // A pull in another tab holds the inbox lock; meanwhile the parent logs on this phone.
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const holding = withLock(INBOX_LOCK, () => gate);
  await mount();
  storeLog(phoneLog);
  release();
  await holding;
  await settle();
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["phone"]);
  assert.ok(localStorage.getItem(BACKUP_KEY) === null, "not linked before the answer");
  assert.ok(button("Restaurar a cópia"));
  assert.ok(button("Manter o diário deste telemóvel"));
});

test("a copy the phone cannot read is not restored: the offer stays, and says it did not work", async () => {
  backupBody = "{not json";
  await mount();
  assert.deepEqual(loadLog().state.entries, []);
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);
  assert.ok(button("Restaurar"), "the button is the retry");
  assert.ok(container.textContent?.includes("Não foi possível. Nada mudou"));

  backupBody = null;
  await act(async () => button("Restaurar").click());
  await settle();
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["cloud"]);
  assert.equal(loadBackupRecord()?.version, 3);
});

test("a saved log gone missing does not let sign-in replace the log this tab shows", async () => {
  storeLog(phoneLog);
  const other = holdBackupLock();
  await mount();
  // The saved log disappears; this tab still shows (and commit still starts from) its log.
  localStorage.removeItem(LOG_KEY);
  other.release();
  await other.holding;
  await settle();
  assert.ok(!localStorage.getItem(LOG_KEY)?.includes('"cloud"'), "the cloud copy was not saved over it");
  assert.ok(localStorage.getItem(BACKUP_KEY) === null, "not linked before the answer");
  assert.ok(button("Restaurar a cópia"), "the parent chooses");
  assert.ok(!container.textContent?.includes("Diário restaurado"));
});

test("after an unreadable copy, a log made on the offer becomes the choice, and one confirmed tap restores", async () => {
  backupBody = "{not json";
  await mount();
  assert.ok(button("Restaurar"));
  // The parent logs in another tab; this one follows it, and the offer becomes the choice.
  storeLog(phoneLog);
  await act(async () => void window.dispatchEvent(new StorageEvent("storage", { key: LOG_KEY, newValue: localStorage.getItem(LOG_KEY) })));
  await settle();
  assert.ok(button("Restaurar a cópia"));

  backupBody = null;
  await act(async () => button("Restaurar a cópia").click());
  await settle();
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["cloud"]);
  assert.equal(loadBackupRecord()?.version, 3);
});

test("Keep this phone's log writes the record under the backup lock", async () => {
  storeLog(phoneLog);
  await mount();
  assert.ok(button("Manter o diário deste telemóvel"));
  const other = holdBackupLock();
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);

  other.release();
  await other.holding;
  await settle();
  assert.equal(loadBackupRecord()?.version, 3);
});

test("Keep after another phone uploaded asks again about the newer copy, and writes nothing", async () => {
  storeLog(phoneLog);
  await mount();
  assert.ok(container.textContent?.includes("1 registo"));
  assert.ok(!container.textContent?.includes("mudou entretanto"));

  // Another phone uploads version 4 while this one shows the choice against version 3.
  serverVersion = 4;
  serverLog = { ...emptyState(), entries: [entry("cloud"), entry("newer"), entry("newest")] };
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  assert.ok(localStorage.getItem(BACKUP_KEY) === null, "the newer copy is not replaced unseen");
  assert.ok(container.textContent?.includes("3 registos"), "the screen describes the newer copy");
  assert.ok(container.textContent?.includes("A cópia na nuvem mudou entretanto"));

  // The parent has now seen it: the same answer goes through, against version 4.
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  assert.equal(loadBackupRecord()?.version, 4);
  assert.ok(!container.textContent?.includes("mudou entretanto"));
});

test("the notice that the cloud copy moved goes when the parent restores instead", async () => {
  storeLog(phoneLog);
  await mount();
  serverVersion = 4;
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  assert.ok(container.textContent?.includes("mudou entretanto"));
  await act(async () => button("Restaurar a cópia").click());
  await settle();
  assert.ok(!container.textContent?.includes("mudou entretanto"));
  assert.equal(loadBackupRecord()?.version, 4);
});

test("Copy writes the record under the backup lock", async () => {
  backupStatus = 404;
  storeLog(phoneLog);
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

// The cloud copy reads its record when it first renders, under the log's provider. A phone linked
// before the keys were renamed must still be linked: asking Copy or Start empty again would put
// the phone's log up against the copy it already shares.
test("a phone linked under the old key name is still linked, and is not asked to choose", async () => {
  storeLog(phoneLog);
  const [oldKey] = MOVED_KEYS[1];
  localStorage.setItem(oldKey, JSON.stringify({ v: 1, ...newRecord("acc", phoneLog, 3) }));
  await mount();
  assert.ok(localStorage.getItem(oldKey) === null);
  assert.equal(loadBackupRecord()?.accountId, "acc");
  assert.ok(button("Começar vazio") === undefined);
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["phone"]);
});

test("Start empty after another tab already linked the phone keeps the log", async () => {
  backupStatus = 404;
  storeLog(phoneLog);
  await mount();
  const other = holdBackupLock();
  await act(async () => button("Começar vazio").click());
  await settle();
  // Another tab answers Copy while this tab's tap waits for the lock.
  localStorage.setItem(BACKUP_KEY, linkedHere);
  other.release();
  await other.holding;
  await settle();
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["phone"]);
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

test("Start empty after another tab signed into another account keeps the log and looks at who is signed in", async () => {
  backupStatus = 404;
  storeLog(phoneLog);
  await mount();
  const other = holdBackupLock();
  await act(async () => button("Começar vazio").click());
  await settle();
  // The other tab signed into another account: the cookie is that account's now.
  sessionAccount = "other-acc";
  localStorage.setItem(BACKUP_KEY, linkedElsewhere);
  const calls = sessionCalls;
  other.release();
  await other.holding;
  await settle();
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["phone"]);
  assert.equal(localStorage.getItem(BACKUP_KEY), linkedElsewhere);
  assert.ok(sessionCalls > calls, "who is signed in was asked again");
});

test("Copy after another tab signed into another account does not replace its record", async () => {
  backupStatus = 404;
  storeLog(phoneLog);
  await mount();
  const other = holdBackupLock();
  await act(async () => button("Copiar").click());
  await settle();
  // The other tab signed into another account: the cookie is that account's now.
  sessionAccount = "other-acc";
  localStorage.setItem(BACKUP_KEY, linkedElsewhere);
  other.release();
  await other.holding;
  await settle();
  assert.equal(localStorage.getItem(BACKUP_KEY), linkedElsewhere);
});

test("Keep after another tab linked the phone leaves its record alone, and the choice goes", async () => {
  storeLog(phoneLog);
  await mount();
  const other = holdBackupLock();
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  localStorage.setItem(BACKUP_KEY, linkedHere);
  other.release();
  await other.holding;
  await settle();
  assert.equal(localStorage.getItem(BACKUP_KEY), linkedHere);
  assert.ok(button("Manter o diário deste telemóvel") === undefined, "the choice screen is gone");
});

test("Restore on the choice screen after another tab kept its log does not replace the phone's log", async () => {
  storeLog(phoneLog);
  await mount();
  const other = holdBackupLock();
  await act(async () => button("Restaurar a cópia").click());
  await settle();
  localStorage.setItem(BACKUP_KEY, linkedHere);
  other.release();
  await other.holding;
  await settle();
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["phone"]);
  assert.equal(localStorage.getItem(BACKUP_KEY), linkedHere);
});

test("an email with $ in it is shown as typed, on the question and on the account line", async () => {
  sessionEmail = "a$&b$'@c.co";
  backupStatus = 404;
  storeLog(phoneLog);
  await mount();
  assert.ok(container.textContent?.includes("a$&b$'@c.co"));
  await act(async () => button("Copiar").click());
  await settle();
  assert.ok(container.textContent?.includes("a$&b$'@c.co"));
  assert.ok(!container.textContent?.includes("{email}"));
});

test("a choice that came from a refused upload: Restore works, and does not once another tab changed the record", async () => {
  putConflicts = true;
  storeLog(phoneLog);
  localStorage.setItem(BACKUP_KEY, JSON.stringify({ v: 1, ...newRecord("acc", null, 1) }));
  await mount();
  assert.ok(button("Restaurar a cópia"), "the refused upload put the choice up");

  // Another tab kept its log meanwhile (it wrote the record): this tab's Restore stands down.
  const other = holdBackupLock();
  await act(async () => button("Restaurar a cópia").click());
  await settle();
  const kept = JSON.stringify({ v: 1, ...newRecord("acc", phoneLog, 3) });
  localStorage.setItem(BACKUP_KEY, kept);
  other.release();
  await other.holding;
  await settle();
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["phone"]);
  assert.equal(localStorage.getItem(BACKUP_KEY), kept);
});

test("a choice that came from a refused upload: Restore replaces the log when nothing changed", async () => {
  putConflicts = true;
  storeLog(phoneLog);
  localStorage.setItem(BACKUP_KEY, JSON.stringify({ v: 1, ...newRecord("acc", null, 1) }));
  await mount();
  await act(async () => button("Restaurar a cópia").click());
  await settle();
  assert.deepEqual(loadLog().state.entries.map((e) => e.id), ["cloud"]);
  assert.equal(loadBackupRecord()?.version, 3);
});

test("a phone whose only data is routine figures is asked to choose, and its side says so", async () => {
  storeLog({ ...emptyState(), routine: [{ fromMonth: 4, wakeWindow: { min: 105, max: 135 } }] });
  await mount();
  assert.ok(button("Restaurar a cópia"), "the parent chooses");
  assert.ok(container.textContent?.includes("Sem registos · rotina ajustada em 1 idade"));
});

const confirmDelete = async () => {
  await act(async () => button("Apagar a conta").click());
  const sheet = document.querySelector('[role="alertdialog"]') as HTMLElement;
  await act(async () =>
    [...sheet.querySelectorAll("button")].find((b) => b.textContent === "Apagar a conta")?.click(),
  );
};

test("a delete that fails says so; Apagar a conta again is the retry, off while it is out, and the notice goes once it works", async () => {
  await mount();
  actions.deleteAccountAction.mockResolvedValueOnce({ ok: false });
  await confirmDelete();
  await settle();
  assert.ok(container.textContent?.includes("Não foi possível apagar a conta"));
  assert.ok(button("Apagar a conta").disabled === false);

  let answer: (value: { ok: boolean }) => void = () => undefined;
  actions.deleteAccountAction.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await confirmDelete();
  // Loading: the button is off and the old notice is gone.
  assert.ok(button("Apagar a conta").disabled);
  assert.ok(!container.textContent?.includes("Não foi possível apagar a conta"));

  await act(async () => answer({ ok: true }));
  await settle();
  assert.equal(actions.deleteAccountAction.mock.calls.length, 2);
  assert.ok(!container.textContent?.includes("Não foi possível apagar a conta"));
});

test("a delete whose call rejects settles to the failure, not to a button that stays off", async () => {
  await mount();
  actions.deleteAccountAction.mockRejectedValueOnce(new Error("offline"));
  await confirmDelete();
  await settle();
  assert.ok(container.textContent?.includes("Não foi possível apagar a conta"));
  assert.ok(button("Apagar a conta").disabled === false);
});

test("a Keep that cannot reach the copy says so, and Manter again keeps", async () => {
  storeLog(phoneLog);
  await mount();
  backupStatus = 500;
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  assert.ok(container.textContent?.includes("Não foi possível. Nada mudou"));
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);

  backupStatus = 200;
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  assert.equal(loadBackupRecord()?.version, 3);
  assert.ok(!container.textContent?.includes("Não foi possível"));
});

test("an answer that failed for one account is not said once another account is signed in", async () => {
  storeLog(phoneLog);
  await mount();
  backupStatus = 500;
  await act(async () => button("Manter o diário deste telemóvel").click());
  await settle();
  assert.ok(container.textContent?.includes("Não foi possível. Nada mudou"));

  // Another tab signs into another account; this tab reads the session again.
  backupStatus = 200;
  sessionAccount = "other-acc";
  await act(async () => void window.dispatchEvent(new StorageEvent("storage", { key: BACKUP_KEY, newValue: null })));
  await settle();
  assert.ok(button("Manter o diário deste telemóvel"), "the other account is asked to choose");
  assert.ok(!container.textContent?.includes("Não foi possível"));
});

test("an answer still out when another account signs in keeps the buttons off, and its failure is not said to that account", async () => {
  storeLog(phoneLog);
  await mount();
  let answer: (value: { ok: boolean }) => void = () => undefined;
  actions.deleteAccountAction.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await confirmDelete();
  assert.ok(button("Apagar a conta").disabled);

  // Another tab signs into another account while the delete is out.
  sessionAccount = "other-acc";
  await act(async () => void window.dispatchEvent(new StorageEvent("storage", { key: BACKUP_KEY, newValue: null })));
  await settle();
  assert.ok(container.textContent?.includes("a@b.co"));
  assert.ok(button("Apagar a conta").disabled, "a tap now would do nothing, so the button says so");
  assert.ok(button("Manter o diário deste telemóvel").disabled);

  await act(async () => answer({ ok: false }));
  await settle();
  assert.ok(!container.textContent?.includes("Não foi possível"), "the failure was the other account's");
  assert.ok(button("Apagar a conta").disabled === false);
  assert.ok(button("Manter o diário deste telemóvel").disabled === false);
});
