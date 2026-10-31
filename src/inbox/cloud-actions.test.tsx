import assert from "node:assert/strict";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { withLock } from "../backup/lock.ts";
import { CloudCopyProvider, CloudCopySection } from "../backup/cloud-copy.tsx";
import { BACKUP_KEY } from "../backup/record.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "../backup/snapshot.ts";
import { emptyState } from "../daybook/storage.ts";
import { DAYBOOK_KEY, loadDaybook } from "../daybook/storage.ts";
import { DaybookProvider, resetDaybookMemoryForTests } from "../daybook/store.tsx";
import type { DaybookState } from "../daybook/types.ts";
import { AssistantInboxProvider } from "./assistant-inbox.tsx";
import { INBOX_KEY, INBOX_LOCK_NAME, loadInboxRecord } from "./record.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Restore and Delete account (cloud copy actions) against the assistant inbox, with the
// network faked: they must not race a pull.

vi.mock("../backup/actions.ts", () => ({
  requestSignInLink: async () => ({ ok: true }),
  signOutAction: async () => undefined,
  deleteAccountAction: async () => ({ ok: true }),
}));

const cloudLog: DaybookState = {
  ...emptyState(),
  entries: [{ id: "cloud", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" }],
};

let root: Root | null;
let container: HTMLDivElement;
let inboxGate: Promise<void> | null;
let inboxItems: unknown[];
let inboxExpired: unknown[];

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  localStorage.clear();
  resetDaybookMemoryForTests();
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  vi.stubEnv("NEXT_PUBLIC_ASSISTANT_INBOX", "1");
  inboxGate = null;
  inboxItems = [];
  inboxExpired = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      if (input === "/api/session") return respond({ signedIn: true, accountId: "acc", email: "a@b.co" });
      if (input === "/api/backup") {
        return respond({
          version: 3,
          hash: hashState(cloudLog),
          body: snapshotJson(snapshotOf(cloudLog)),
          summary: summarizeSnapshot(snapshotOf(cloudLog)),
        });
      }
      if (input === "/api/inbox") {
        await inboxGate;
        return respond({ items: inboxItems, expired: inboxExpired });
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
          <AssistantInboxProvider>
            <CloudCopySection />
          </AssistantInboxProvider>
        </CloudCopyProvider>
      </DaybookProvider>,
    );
  });
  await settle();
}

const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as HTMLButtonElement;

test("Restore waits for a pull that holds the inbox lock, so the pull cannot put the old log back", async () => {
  // An empty phone, and the account has a copy: Restaurar is offered.
  await mount();
  assert.ok(button("Restaurar"));

  let release: () => void = () => undefined;
  const holding = withLock(INBOX_LOCK_NAME, () => new Promise<void>((resolve) => (release = resolve)));
  await act(async () => button("Restaurar").click());
  await settle();
  // Still waiting for the lock: the log has not been replaced yet.
  assert.deepEqual(loadDaybook().state.entries, []);

  release();
  await holding;
  await settle();
  assert.deepEqual(loadDaybook().state.entries.map((entry) => entry.id), ["cloud"]);
});

test("after Delete account, a peek whose answer arrives later writes nothing back", async () => {
  // A phone with a log and no link: signed in, "Copiar" is asked, so the inbox only looks.
  localStorage.setItem(
    DAYBOOK_KEY,
    JSON.stringify({ ...emptyState(), version: 1, entries: [{ id: "hand", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" }] }),
  );
  let open: () => void = () => undefined;
  inboxGate = new Promise<void>((resolve) => (open = resolve));
  inboxItems = [];
  inboxExpired = [{ id: "late", heard: "dormiu" }];
  await mount();
  assert.ok(localStorage.getItem(BACKUP_KEY) === null);

  // The parent deletes the account while the inbox GET is still out.
  await act(async () => button("Apagar a conta").click());
  // The question is a sheet in the app, answered with its own button.
  const sheet = document.querySelector('[role="alertdialog"]') as HTMLElement;
  await act(async () =>
    [...sheet.querySelectorAll("button")].find((b) => b.textContent === "Apagar a conta")?.click(),
  );
  await settle();
  open();
  await settle();
  assert.ok(localStorage.getItem(INBOX_KEY) === null);
  assert.ok(loadInboxRecord() === null);
});

test("after Delete account, a peek in another tab that writes its record later cannot bring it back", async () => {
  localStorage.setItem(
    DAYBOOK_KEY,
    JSON.stringify({ ...emptyState(), version: 1, entries: [{ id: "hand", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" }] }),
  );
  await mount();
  // The other tab's peek holds the inbox lock across its GET; this tab never hears of it.
  let release: () => void = () => undefined;
  const holding = withLock(INBOX_LOCK_NAME, async () => {
    await new Promise<void>((resolve) => (release = resolve));
    localStorage.setItem(
      INBOX_KEY,
      JSON.stringify({ v: 1, accountId: "acc", unacked: [], outcomes: [], held: [], confirmed: [], waiting: 0, lastPullAt: null }),
    );
  });

  await act(async () => button("Apagar a conta").click());
  const sheet = document.querySelector('[role="alertdialog"]') as HTMLElement;
  await act(async () =>
    [...sheet.querySelectorAll("button")].find((b) => b.textContent === "Apagar a conta")?.click(),
  );
  await settle();
  release();
  await holding;
  await settle();
  assert.ok(localStorage.getItem(INBOX_KEY) === null);
});
