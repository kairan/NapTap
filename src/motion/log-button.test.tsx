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
import { afterEach, test } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ConfirmPop, useConfirmFlash } from "./confirm-pop.tsx";
import { LogButton } from "./log-button.tsx";
import { LogMotionRoot } from "./root.tsx";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(async () => {
  if (root) {
    const current = root;
    await act(async () => {
      current.unmount();
    });
  }
  root = null;
  container?.remove();
  container = null;
});

async function render(ui: ReactNode, night = false) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<LogMotionRoot night={night}>{ui}</LogMotionRoot>);
  });
  return container;
}

test("a log tap fires at once and a second tap is not blocked", async () => {
  const clicks: number[] = [];
  const host = await render(
    <LogButton onClick={() => clicks.push(Date.now())}>Molhada</LogButton>,
  );
  const button = host.querySelector("button");
  assert.ok(button);
  await act(async () => {
    button.click();
    button.click();
  });
  assert.equal(clicks.length, 2);
  assert.ok(clicks[1]! - clicks[0]! < 50, "second tap must not wait for the spring");
});

test("focus and aria pass through the press wrapper", async () => {
  const host = await render(
    <LogButton aria-label="Acordou" glyph="stop" running>
      Acordou
    </LogButton>,
  );
  const button = host.querySelector("button");
  assert.ok(button);
  assert.equal(button.getAttribute("aria-label"), "Acordou");
  assert.ok(button.classList.contains("log-press"));
  assert.ok(button.querySelector(".log-press-visual"));
  assert.equal(button.querySelector("[data-mode]")?.getAttribute("data-mode"), "stop");
  assert.ok(button.hasAttribute("data-running"));
  assert.ok(button.hasAttribute("data-log-alive"));
});

function FlipGlyph() {
  const [mode, setMode] = useState<"start" | "stop">("start");
  return (
    <LogButton glyph={mode} running={mode === "stop"} onClick={() => setMode("stop")}>
      {mode === "start" ? "Iniciar" : "Parar"}
    </LogButton>
  );
}

test("the play glyph morphs to stop when the timer starts", async () => {
  const host = await render(<FlipGlyph />);
  const button = host.querySelector("button");
  assert.ok(button);
  assert.equal(button.querySelector("[data-mode]")?.getAttribute("data-mode"), "start");
  await act(async () => {
    button.click();
  });
  assert.equal(button.querySelector("[data-mode]")?.getAttribute("data-mode"), "stop");
  assert.equal(button.textContent?.trim(), "Parar");
});

test("reduced motion skips the squash, the pulse and the confirm burst", async () => {
  const original = window.matchMedia;
  window.matchMedia = (query: string) => ({
    matches: query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  });
  try {
    const host = await render(
      <LogButton glyph="start" running>
        Dormir agora
      </LogButton>,
    );
    const button = host.querySelector("button");
    assert.ok(button);
    assert.equal(button.hasAttribute("data-log-alive"), false);
    await act(async () => {
      button.dispatchEvent(new window.PointerEvent("pointerdown", { button: 0, bubbles: true }));
    });
    const visual = button.querySelector(".log-press-visual") as HTMLElement;
    assert.ok(visual);
    assert.ok(!visual.style.transform || visual.style.transform === "none");
  } finally {
    window.matchMedia = original;
  }
});

test("a press that leaves the button while held ends the squash", async () => {
  const host = await render(<LogButton>Molhada</LogButton>);
  const button = host.querySelector("button");
  assert.ok(button);
  const visual = button.querySelector(".log-press-visual") as HTMLElement;
  const fire = (type: string, init: PointerEventInit) =>
    act(async () => {
      button.dispatchEvent(new window.PointerEvent(type, { bubbles: true, ...init }));
    });
  await fire("pointerdown", { button: 0, buttons: 1 });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.ok(visual.style.transform && visual.style.transform !== "none", "squashed while held");
  // React derives onPointerLeave from pointerout, not from a dispatched pointerleave.
  await fire("pointerout", { buttons: 1 });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 800));
  });
  assert.ok(
    !visual.style.transform || /scale(Y)?\(1\)|none/.test(visual.style.transform),
    `released after leaving, got ${visual.style.transform}`,
  );
});

test("the confirm burst is silent: no Registado or Desfazer copy", async () => {
  const host = await render(<ConfirmPop show />);
  const pop = host.querySelector('[data-testid="log-confirm"]');
  assert.ok(pop);
  assert.equal(pop.getAttribute("aria-hidden"), "true");
  assert.ok(pop.hasAttribute("data-show"));
  assert.doesNotMatch(host.textContent ?? "", /Desfazer|Registado/);
});

function FlashProbe({ onLogged }: { onLogged: () => void }) {
  const [, flash] = useConfirmFlash();
  return (
    <button
      type="button"
      onClick={() => {
        flash("diaper");
        onLogged();
      }}
    >
      Molhada
    </button>
  );
}

test("useConfirmFlash does not delay the log itself", async () => {
  let logged = false;
  const host = await render(<FlashProbe onLogged={() => { logged = true; }} />);
  await act(async () => {
    host.querySelector("button")?.click();
  });
  assert.equal(logged, true);
});
