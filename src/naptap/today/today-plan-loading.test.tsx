import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { act, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { referenceAge, resolveAge } from "@/naptap/domain/routine.ts";
import type { SleepEntry } from "@/naptap/domain/types.ts";
import { TodayPlan } from "./today-plan.tsx";

// The other tests get their chunks before they start (vitest-dynamic-setup.tsx). This one is about
// the wait, so it takes the next/dynamic the app router is built with.
vi.mock("next/dynamic", async () => {
  const real = await vi.importActual<{ default: unknown }>("next/dist/shared/lib/app-dynamic.js");
  const inner = real.default as { default?: unknown };
  return { default: inner.default ?? inner };
});

afterEach(() => document.body.replaceChildren());

test("Hoje stays on screen while the wheels are fetched, and they open when they arrive", async () => {
  const now = new Date(2026, 8, 28, 12, 0);
  const night: SleepEntry = {
    id: "night",
    kind: "sleep",
    startedAt: new Date(2026, 8, 27, 20, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 7, 0).toISOString(),
    sleepKind: "night",
    note: "",
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <Suspense fallback={<p id="app-hidden" />}>
        <TodayPlan
          entries={[night]}
          routine={resolveAge(referenceAge(5), [])}
          simulation={null}
          now={now}
          locale="pt"
          onSimulate={() => {}}
          onEdit={() => {}}
        />
      </Suspense>,
    ),
  );
  const nap = container.querySelector<HTMLElement>("button.naptap-plan-block");
  assert.ok(nap);
  // Not awaited: what is on screen right after the tap, with the wheels still on their way.
  act(() => nap.click());
  assert.equal(nap.getAttribute("aria-expanded"), "true");
  assert.ok(document.getElementById("app-hidden") === null, "the whole app waited for the wheels");
  assert.ok(container.querySelector(".naptap-plan-editor") === null, "the wheels were there already");
  await vi.waitFor(async () => {
    await act(async () => {});
    assert.ok(container.querySelector(".naptap-plan-editor"));
  });
  await act(async () => root.unmount());
});
