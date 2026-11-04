import assert from "node:assert/strict";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { DAYBOOK_KEY, emptyState, loadDaybook, saveDaybook } from "./storage.ts";
import {
  DaybookProvider,
  resetDaybookMemoryForTests,
  useDaybook,
  type DaybookApi,
} from "./store.tsx";
import type { DaybookEntry, DaybookState } from "@/daybook/domain/types.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Another tab of this phone is simulated by writing the saved log directly: this tab gets no
// storage event, as with a tab restored from the back-forward cache or frozen in the background.

let api: DaybookApi;
let root: Root;
let container: HTMLDivElement;

function Probe({ onApi }: { onApi: (value: DaybookApi) => void }) {
  const value = useDaybook();
  useEffect(() => {
    onApi(value);
  });
  return null;
}

const diaper = (id: string): DaybookEntry => ({
  id,
  kind: "diaper",
  at: "2026-10-20T08:00:00.000Z",
  condition: "wet",
  note: "",
});

const withEntries = (...ids: string[]): DaybookState => ({
  ...emptyState(),
  entries: ids.map(diaper),
});

async function mount() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <DaybookProvider>
        <Probe onApi={(value) => (api = value)} />
      </DaybookProvider>,
    );
  });
}

beforeEach(() => {
  localStorage.clear();
  resetDaybookMemoryForTests();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  localStorage.clear();
  resetDaybookMemoryForTests();
});

const ids = (state: DaybookState) => state.entries.map((entry) => entry.id).sort();

test("a commit keeps the entry another tab saved without sending this tab an event", async () => {
  saveDaybook(withEntries("a"));
  await mount();
  assert.deepEqual(ids(api.store), ["a"]);

  // The other tab adds "b"; this tab never hears of it.
  saveDaybook(withEntries("a", "b"));

  await act(async () => {
    api.commit((state) => ({ ...state, entries: [...state.entries, diaper("c")] }));
  });

  assert.deepEqual(ids(loadDaybook().state), ["a", "b", "c"]);
  assert.deepEqual(ids(api.store), ["a", "b", "c"]);
});

test("a commit that cannot be saved keeps what the other tab saved and raises the notice", async () => {
  saveDaybook(withEntries("a"));
  await mount();
  saveDaybook(withEntries("a", "b"));
  const full = vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  try {
    await act(async () => {
      api.commit((state) => ({ ...state, entries: [...state.entries, diaper("c")] }));
    });
  } finally {
    full.mockRestore();
  }
  assert.equal(api.saveError, true);
  assert.deepEqual(ids(api.store), ["a", "b"]);
  assert.deepEqual(ids(loadDaybook().state), ["a", "b"]);
});

test("a damaged or missing save is not followed, so the log in memory survives", async () => {
  saveDaybook(withEntries("a"));
  await mount();

  localStorage.setItem(DAYBOOK_KEY, "{not json");
  await act(async () => {
    api.commit((state) => ({ ...state, entries: [...state.entries, diaper("b")] }));
  });
  assert.deepEqual(ids(api.store), ["a", "b"]);
  assert.deepEqual(ids(loadDaybook().state), ["a", "b"]);

  localStorage.removeItem(DAYBOOK_KEY);
  await act(async () => {
    api.commit((state) => ({ ...state, entries: [...state.entries, diaper("c")] }));
  });
  assert.deepEqual(ids(api.store), ["a", "b", "c"]);
  assert.deepEqual(ids(loadDaybook().state), ["a", "b", "c"]);
});

test("a tab shown again from the back-forward cache, or made visible, follows the saved log", async () => {
  saveDaybook(withEntries("a"));
  await mount();

  saveDaybook(withEntries("a", "b"));
  await act(async () => {
    window.dispatchEvent(Object.assign(new window.Event("pageshow"), { persisted: false }));
  });
  assert.deepEqual(ids(api.store), ["a"]);
  await act(async () => {
    window.dispatchEvent(Object.assign(new window.Event("pageshow"), { persisted: true }));
  });
  assert.deepEqual(ids(api.store), ["a", "b"]);

  saveDaybook(withEntries("a", "b", "c"));
  await act(async () => {
    document.dispatchEvent(new window.Event("visibilitychange"));
  });
  assert.deepEqual(ids(api.store), ["a", "b", "c"]);
});

test("readNow follows the real clock between two ticks of the shown clock", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date(2026, 9, 20, 12, 0, 0));
    await mount();
    const shown = api.now;
    vi.setSystemTime(shown + 700);
    // A save is stamped with this, not with the shown second, so two taps within one tick differ.
    assert.equal(api.now, shown);
    assert.ok(api.readNow);
    assert.equal(api.readNow(), shown + 700);
  } finally {
    vi.useRealTimers();
  }
});
