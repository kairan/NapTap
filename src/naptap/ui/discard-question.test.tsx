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
import { act, useEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DiscardQuestion, QUESTION_TAP_WINDOW_MS, useCloseGuard } from "./discard-question.tsx";

type Controls = { close: () => void; stop: (formStays?: boolean) => void };

// A sheet reduced to what the guard sees: a field, and the question in its place while asking.
function Probe({ controlsRef }: { controlsRef: { current: Controls | null } }) {
  const closeRef = useRef<(event?: Event) => void>(() => undefined);
  const guard = useCloseGuard(true, () => undefined, closeRef);
  useEffect(() => {
    controlsRef.current = { close: () => closeRef.current(), stop: guard.stopAsking };
  });
  return (
    <>
      <input id="field" />
      {guard.asking ? <DiscardQuestion locale="pt" onDiscard={() => undefined} onSave={() => undefined} /> : null}
    </>
  );
}

let root: Root | null = null;
let offset = 0;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  offset = 0;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function render() {
  const base = Date.now();
  vi.spyOn(Date, "now").mockImplementation(() => base + offset);
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  const controls: { current: Controls | null } = { current: null };
  await act(async () => root?.render(<Probe controlsRef={controls} />));
  const field = document.getElementById("field") as HTMLInputElement;
  field.focus();
  await act(async () => controls.current?.close());
  assert.ok(document.querySelector('[data-action="discard-confirm"]'), "the question is up");
  assert.notEqual(document.activeElement, field, "focus is on the question");
  return { controls, field };
}

test("a question that goes because the sheet closes moves no focus to the field", async () => {
  const { controls, field } = await render();
  await act(async () => controls.current?.stop());
  assert.notEqual(document.activeElement, field);
});

test("a question that goes because the form stays gives focus back to the field", async () => {
  const { controls, field } = await render();
  await act(async () => controls.current?.stop(true));
  assert.equal(document.activeElement, field);
});

test("going back with a close after the tap window gives focus back to the field", async () => {
  const { controls, field } = await render();
  offset += QUESTION_TAP_WINDOW_MS;
  await act(async () => controls.current?.close());
  assert.ok(document.querySelector('[data-action="discard-confirm"]') === null);
  assert.equal(document.activeElement, field);
});
