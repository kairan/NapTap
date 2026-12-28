import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
  MutationObserver: dom.window.MutationObserver,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import assert from "node:assert/strict";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { useSideScroll } from "./use-side-scroll.ts";

// happy-dom lays nothing out, so a test says which item changed size, and how wide the row's content is.
const watched = new Map<Element, () => void>();

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(readonly resized: () => void) {}
      observe(item: Element) {
        watched.set(item, this.resized);
      }
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  watched.clear();
  document.body.innerHTML = "";
});

function Row({ ids }: { ids: string[] }) {
  const ref = useSideScroll(ids.length);
  return (
    <div ref={ref}>
      {ids.map((id) => (
        <button key={id} id={id} type="button" />
      ))}
    </div>
  );
}

async function renderRow(ids: string[]) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => root.render(<Row ids={ids} />));
  const row = container.firstElementChild;
  assert.ok(row);
  Object.defineProperty(row, "clientWidth", { configurable: true, value: 390 });
  const contentWidth = (px: number) => Object.defineProperty(row, "scrollWidth", { configurable: true, value: px });
  contentWidth(390);
  return {
    row,
    contentWidth,
    show: (next: string[]) => act(async () => root.render(<Row ids={next} />)),
    resize: (id: string) => {
      const item = row.querySelector(`#${id}`);
      assert.ok(item);
      watched.get(item)?.();
    },
    unmount: () => act(async () => root.unmount()),
  };
}

test("an item that widens in place marks the edge it now hides", async () => {
  const { row, contentWidth, resize, unmount } = await renderRow(["sleep", "breast"]);
  assert.ok(!row.hasAttribute("data-more-end"));
  contentWidth(420);
  resize("breast");
  assert.ok(row.hasAttribute("data-more-end"));
  await unmount();
});

test("an item swapped for another marks the edge, at once and when it widens later", async () => {
  const { row, contentWidth, show, resize, unmount } = await renderRow(["sleep", "bath"]);
  contentWidth(420);
  await show(["sleep", "walk"]);
  assert.ok(row.hasAttribute("data-more-end"));
  contentWidth(390);
  resize("walk");
  assert.ok(!row.hasAttribute("data-more-end"));
  await unmount();
});
