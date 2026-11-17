import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
  KeyboardEvent: dom.window.KeyboardEvent,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ConfirmSheet } from "./confirm-sheet.tsx";

let root: Root | null = null;
let container: HTMLElement;
let sky: HTMLElement;
const onCancel = vi.fn();
const onConfirm = vi.fn();

beforeEach(async () => {
  onCancel.mockClear();
  onConfirm.mockClear();
  sky = document.createElement("main");
  sky.className = "sky";
  container = document.createElement("div");
  sky.appendChild(container);
  document.body.appendChild(sky);
  root = createRoot(container);
  await act(async () =>
    root?.render(
      <ConfirmSheet
        name="delete-account"
        title="Apagar?"
        cancel="Cancelar"
        confirm="Apagar a conta"
        problem={null}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    ),
  );
});

afterEach(async () => {
  await act(async () => root?.unmount());
  sky.remove();
});

function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent === name);
  assert.ok(found, `no button ${name}`);
  return found as HTMLButtonElement;
}

test("it is a modal alert dialog drawn inside the sky, named by its question", () => {
  const dialog = sky.querySelector('[role="alertdialog"]');
  assert.ok(dialog, "the dialog is a child of .sky, not of the screen that opened it");
  assert.equal(dialog.getAttribute("aria-modal"), "true");
  assert.equal(document.getElementById(dialog.getAttribute("aria-labelledby") ?? "")?.textContent, "Apagar?");
});

test("focus starts on the safe answer", () => {
  assert.equal(document.activeElement, button("Cancelar"));
});

test("the confirm button waits while another action is running", async () => {
  await act(async () =>
    root?.render(
      <ConfirmSheet name="delete-account" title="Apagar?" cancel="Cancelar" confirm="Apagar a conta" busy problem={null} onCancel={onCancel} onConfirm={onConfirm} />,
    ),
  );
  assert.equal(button("Apagar a conta").disabled, true);
  assert.equal(button("Cancelar").disabled, false);
});

test("a sheet that stays open on a failure says it inside the sheet", async () => {
  assert.ok(sky.querySelector('[role="alertdialog"] [role="alert"]') === null);
  await act(async () =>
    root?.render(
      <ConfirmSheet name="delete-account" title="Apagar?" cancel="Cancelar" confirm="Apagar a conta" problem="Tente outra vez." onCancel={onCancel} onConfirm={onConfirm} />,
    ),
  );
  assert.equal(sky.querySelector('[role="alertdialog"] [role="alert"]')?.textContent, "Tente outra vez.");
});

test("Cancelar, Escape and the dimmed page answer no; the other button answers yes", async () => {
  await act(async () => button("Cancelar").click());
  assert.equal(onCancel.mock.calls.length, 1);
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.equal(onCancel.mock.calls.length, 2);
  await act(async () => (sky.querySelector(".naptap-sheet-bg") as HTMLElement).click());
  assert.equal(onCancel.mock.calls.length, 3);
  assert.equal(onConfirm.mock.calls.length, 0);
  await act(async () => button("Apagar a conta").click());
  assert.equal(onConfirm.mock.calls.length, 1);
});
