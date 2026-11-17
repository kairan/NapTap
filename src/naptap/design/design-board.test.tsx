import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import path from "node:path";
import { readStylesheets } from "@/naptap/stylesheets.ts";

const dom = new Window({ url: "http://localhost/design" });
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
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { SkyAppearance } from "@/naptap/domain/appearance.ts";
import { DesignBoard } from "./design-board.tsx";
import { designPageEnabled } from "./flag.ts";

const style = document.createElement("style");
style.textContent = `${readStylesheets()}\n${readFileSync(path.join(process.cwd(), "src/naptap/design/design.css"), "utf8")}`;
document.head.appendChild(style);

afterEach(() => {
  vi.unstubAllEnvs();
  document.body.innerHTML = "";
});

for (const sky of ["dawn", "day", "dusk", "night"] as SkyAppearance[]) {
  test(`the board draws every section in the ${sky} sky without touching the parent's log`, async () => {
    localStorage.clear();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<DesignBoard initialSky={sky} />));

    const board = container.querySelector('[data-testid="design-board"]');
    assert.ok(board, "the board rendered");
    assert.ok(board.classList.contains(`sky-${sky}`));
    for (const id of ["foundations", "navigation", "content", "flows"]) {
      assert.ok(container.querySelector(`#${id}`), `section ${id}`);
    }
    const pressed = [...container.querySelectorAll('.naptap-design-bar button[aria-pressed="true"]')].map(
      (button) => button.textContent,
    );
    assert.equal(pressed.length, 2, "one sky and one language chosen");
    assert.equal(localStorage.length, 0, "nothing on the board writes storage");

    await act(async () => root.unmount());
  });
}

test("the design page is off in a production build unless NEXT_PUBLIC_DESIGN_PAGE=1", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_DESIGN_PAGE", "");
  assert.equal(designPageEnabled(), false);
  vi.stubEnv("NEXT_PUBLIC_DESIGN_PAGE", "1");
  assert.equal(designPageEnabled(), true);
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_DESIGN_PAGE", "");
  assert.equal(designPageEnabled(), true);
});

// A frame that says "the phone could not write" must show the failure: a tap on an untouched entry
// writes nothing and fails nothing. It holds under development's double effects, and with the
// clock stopped, as `pnpm run screenshots` stops it: fake timers that never run.
test("every frame drawn after a failed save shows the failure", async () => {
  vi.useFakeTimers();
  try {
    localStorage.clear();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () =>
      root.render(
        <StrictMode>
          <DesignBoard initialSky="day" />
        </StrictMode>,
      ),
    );
    const frames = [...container.querySelectorAll(".naptap-design-screen")];
    assert.ok(frames.length >= 3, "the dock, the edit flow and the notices each draw one");
    for (const frame of frames) {
      assert.ok(frame.querySelector(".naptap-edit-problem"), `no failure in: ${frame.textContent?.slice(0, 60)}`);
    }
    await act(async () => root.unmount());
  } finally {
    vi.useRealTimers();
  }
});
