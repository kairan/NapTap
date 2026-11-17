import assert from "node:assert/strict";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { changed } from "@/naptap/domain/change.ts";
import { MOVED_KEYS } from "./legacy-keys.ts";
import { LOG_KEY, emptyState, loadLog, saveLog } from "./storage.ts";
import {
  LogProvider,
  resetLogMemoryForTests,
  useLog,
  type LogApi,
} from "./store.tsx";
import type { LogEntry, LogState } from "@/naptap/domain/types.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Another tab of this phone is simulated by writing the saved log directly: this tab gets no
// storage event, as with a tab restored from the back-forward cache or frozen in the background.

let api: LogApi;
let root: Root;
let container: HTMLDivElement;

function Probe({ onApi }: { onApi: (value: LogApi) => void }) {
  const value = useLog();
  useEffect(() => {
    onApi(value);
  });
  return null;
}

const diaper = (id: string): LogEntry => ({
  id,
  kind: "diaper",
  at: "2026-10-20T08:00:00.000Z",
  condition: "wet",
  note: "",
});

const withEntries = (...ids: string[]): LogState => ({
  ...emptyState(),
  entries: ids.map(diaper),
});

async function mount() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <LogProvider>
        <Probe onApi={(value) => (api = value)} />
      </LogProvider>,
    );
  });
}

beforeEach(() => {
  localStorage.clear();
  resetLogMemoryForTests();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  localStorage.clear();
  resetLogMemoryForTests();
});

const ids = (state: LogState) => state.entries.map((entry) => entry.id).sort();

test("a log saved under the old key name is the log, and the next save goes to the new key", async () => {
  const [oldKey] = MOVED_KEYS[0];
  localStorage.setItem(oldKey, JSON.stringify({ ...withEntries("a"), version: 1 }));
  await mount();
  assert.deepEqual(ids(api.store), ["a"]);
  assert.ok(localStorage.getItem(oldKey) === null);
  assert.deepEqual(ids(loadLog().state), ["a"]);

  await act(async () => {
    api.commit((state) => changed({ ...state, entries: [...state.entries, diaper("b")] }));
  });
  assert.ok(localStorage.getItem(oldKey) === null);
  assert.deepEqual(ids(loadLog().state), ["a", "b"]);
  assert.ok(localStorage.getItem(LOG_KEY) !== null);
});

test("a commit keeps the entry another tab saved without sending this tab an event", async () => {
  saveLog(withEntries("a"));
  await mount();
  assert.deepEqual(ids(api.store), ["a"]);

  // The other tab adds "b"; this tab never hears of it.
  saveLog(withEntries("a", "b"));

  await act(async () => {
    api.commit((state) => changed({ ...state, entries: [...state.entries, diaper("c")] }));
  });

  assert.deepEqual(ids(loadLog().state), ["a", "b", "c"]);
  assert.deepEqual(ids(api.store), ["a", "b", "c"]);
});

test("a commit that cannot be saved keeps what the other tab saved and raises the notice", async () => {
  saveLog(withEntries("a"));
  await mount();
  saveLog(withEntries("a", "b"));
  const full = vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  try {
    await act(async () => {
      api.commit((state) => changed({ ...state, entries: [...state.entries, diaper("c")] }));
    });
  } finally {
    full.mockRestore();
  }
  assert.equal(api.saveError, true);
  assert.deepEqual(ids(api.store), ["a", "b"]);
  assert.deepEqual(ids(loadLog().state), ["a", "b"]);
});

test("a damaged or missing save is not followed, so the log in memory survives", async () => {
  saveLog(withEntries("a"));
  await mount();

  localStorage.setItem(LOG_KEY, "{not json");
  await act(async () => {
    api.commit((state) => changed({ ...state, entries: [...state.entries, diaper("b")] }));
  });
  assert.deepEqual(ids(api.store), ["a", "b"]);
  assert.deepEqual(ids(loadLog().state), ["a", "b"]);

  localStorage.removeItem(LOG_KEY);
  await act(async () => {
    api.commit((state) => changed({ ...state, entries: [...state.entries, diaper("c")] }));
  });
  assert.deepEqual(ids(api.store), ["a", "b", "c"]);
  assert.deepEqual(ids(loadLog().state), ["a", "b", "c"]);
});

test("a tab shown again from the back-forward cache, or made visible, follows the saved log", async () => {
  saveLog(withEntries("a"));
  await mount();

  saveLog(withEntries("a", "b"));
  await act(async () => {
    window.dispatchEvent(Object.assign(new window.Event("pageshow"), { persisted: false }));
  });
  assert.deepEqual(ids(api.store), ["a"]);
  await act(async () => {
    window.dispatchEvent(Object.assign(new window.Event("pageshow"), { persisted: true }));
  });
  assert.deepEqual(ids(api.store), ["a", "b"]);

  saveLog(withEntries("a", "b", "c"));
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
