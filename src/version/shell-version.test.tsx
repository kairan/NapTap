import assert from "node:assert/strict";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { useAssistantInboxState } from "@/inbox/assistant-inbox.tsx";
import { idle } from "@/naptap/domain/remote.ts";
import { AppShell } from "@/naptap/shell.tsx";
import { emptyState } from "@/naptap/storage/storage.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";

// What the shell tells useNewVersion, on the real shell: a form, and a key held over the screens.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/inbox/assistant-inbox.tsx", () => ({ useAssistantInboxState: vi.fn(() => null) }));

const now = new Date(2026, 8, 28, 15).getTime();
const api: LogApi = {
  now,
  readNow: () => now,
  ready: true,
  recovered: false,
  saveError: false,
  store: emptyState(),
  commit: () => {
    throw new Error("nothing is logged here");
  },
};

let root: Root;
let container: HTMLElement;
let reload: ReturnType<typeof vi.fn>;

async function comeBack() {
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function open() {
  await act(async () =>
    root.render(
      <LogTestProvider value={api}>
        <AppShell />
      </LogTestProvider>,
    ),
  );
}

beforeEach(() => {
  reload = vi.fn();
  vi.spyOn(window.location, "reload").mockImplementation(reload as () => void);
  vi.stubGlobal("fetch", async () => Response.json({ version: "new" }));
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.mocked(useAssistantInboxState).mockReturnValue(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("coming back to Hoje at rest loads the new version", async () => {
  await open();
  await comeBack();
  assert.equal(reload.mock.calls.length, 1);
});

test("the baby sheet left open keeps the app", async () => {
  await open();
  await act(async () => container.querySelector<HTMLElement>(".naptap-top-link")!.click());
  await comeBack();
  assert.equal(reload.mock.calls.length, 0);
});

test("the assistant key shown once keeps the app on Hoje too", async () => {
  const held = { landing: null, revealedKey: "only-copy", keyCall: idle };
  vi.mocked(useAssistantInboxState).mockReturnValue(held as unknown as ReturnType<typeof useAssistantInboxState>);
  await open();
  await comeBack();
  assert.equal(reload.mock.calls.length, 0);
});
