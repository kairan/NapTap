import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  StorageEvent: dom.window.StorageEvent,
  Event: dom.window.Event,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import assert from "node:assert/strict";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, test, vi } from "vitest";
import { DISMISSED_KEY, parseDismissed, serializeDismissed, type DismissedMap } from "./dismissed-list.ts";
import { useDismissedReminders } from "./dismissed.ts";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  document.body.innerHTML = "";
});

async function mountHook() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let latest: DismissedMap = new Map();
  let dismissFn: (key: string, dueAtMs: number) => void = () => {};

  function Probe() {
    const [dismissed, dismiss] = useDismissedReminders();
    latest = dismissed;
    dismissFn = dismiss;
    return null;
  }

  await act(async () => {
    root.render(<Probe />);
  });

  return {
    get: () => latest,
    dismiss: (key: string, dueAtMs: number) =>
      act(async () => {
        dismissFn(key, dueAtMs);
      }),
    unmount: () =>
      act(async () => {
        root.unmount();
      }),
  };
}

describe("useDismissedReminders", () => {
  test("follows cross-tab storage events, pageshow (bfcache), and visibilitychange", async () => {
    const view = await mountHook();
    assert.equal(view.get().size, 0);

    // Another tab writes a dismissal and fires a storage event.
    const tabB = new Map([["sleep", 1_000_000]]);
    window.localStorage.setItem(DISMISSED_KEY, serializeDismissed(tabB));
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key: DISMISSED_KEY }));
    });
    assert.equal(view.get().get("sleep"), 1_000_000);

    // Another tab adds a second dismissal while this tab was frozen (missed storage event), then visibility returns.
    tabB.set("breast", 2_000_000);
    window.localStorage.setItem(DISMISSED_KEY, serializeDismissed(tabB));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(view.get().get("breast"), 2_000_000);

    // Restoring from bfcache re-reads storage via pageshow (persisted: true).
    tabB.set("medicine", 3_000_000);
    window.localStorage.setItem(DISMISSED_KEY, serializeDismissed(tabB));
    await act(async () => {
      const ev = new Event("pageshow") as Event & { persisted: boolean };
      Object.defineProperty(ev, "persisted", { value: true });
      window.dispatchEvent(ev);
    });
    assert.equal(view.get().get("medicine"), 3_000_000);

    await view.unmount();
  });

  test("re-reads storage at write time so dismissing in one tab keeps another tab's dismissal", async () => {
    const view = await mountHook();
    // Tab B dismissed "sleep" without this tab receiving a storage event.
    window.localStorage.setItem(DISMISSED_KEY, serializeDismissed(new Map([["sleep", 1_000_000]])));

    // This tab dismisses "medicine": both "sleep" and "medicine" survive.
    await view.dismiss("medicine", 2_000_000);
    const stored = parseDismissed(window.localStorage.getItem(DISMISSED_KEY));
    assert.equal(stored.get("sleep"), 1_000_000);
    assert.equal(stored.get("medicine"), 2_000_000);
    assert.equal(view.get().size, 2);

    await view.unmount();
  });

  test("keeps session dismissals across visibilitychange when getItem works but setItem throws (full quota)", async () => {
    window.localStorage.setItem(DISMISSED_KEY, serializeDismissed(new Map([["sleep", 1_000_000]])));
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    const view = await mountHook();
    assert.equal(view.get().get("sleep"), 1_000_000);

    await view.dismiss("breast", 2_000_000);
    assert.equal(view.get().get("breast"), 2_000_000);

    // A later visibility sync re-reads storage (which lacks "breast"), yet keeps the unsaved dismissal.
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(view.get().get("sleep"), 1_000_000);
    assert.equal(view.get().get("breast"), 2_000_000);

    await view.unmount();
  });
});
