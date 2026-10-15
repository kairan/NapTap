import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

import assert from "node:assert/strict";
import { afterEach, test } from "vitest";
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BabyDialog } from "@/daybook/baby-dialog";
import { SkyShell } from "@/daybook/sky-shell";
import { emptyState } from "@/daybook/storage.ts";
import { DaybookTestProvider, type DaybookApi } from "@/daybook/store.tsx";
import type { DaybookState } from "@/daybook/types.ts";

const nowMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

function Harness({
  initial,
  failWrites = false,
  onStore,
  children,
}: {
  initial: DaybookState;
  failWrites?: boolean;
  onStore: (read: () => DaybookState) => void;
  children: React.ReactNode;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    onStore(() => storeRef.current);
  }, [onStore]);
  const api: DaybookApi = {
    now: nowMs,
    ready: true,
    recovered: false,
    saveError: false,
    showLegacyHint: false,
    store,
    commit(recipe) {
      const next = recipe(storeRef.current);
      if (failWrites || next === storeRef.current) return false;
      storeRef.current = next;
      setStore(next);
      return true;
    },
    dismissLegacyHint: () => undefined,
  };
  return <DaybookTestProvider value={api}>{children}</DaybookTestProvider>;
}

// Every mounted root is torn down in afterEach, even when an assertion threw: a Base UI modal
// left open by a failed test would otherwise fight the next test's modal for focus, forever.
const mounted: { root: Root; container: HTMLElement }[] = [];

afterEach(async () => {
  for (const { root, container } of mounted.splice(0)) {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  }
  document.body.replaceChildren();
});

async function mount(
  initial: DaybookState,
  options: { failWrites?: boolean; classic?: boolean } = {},
) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  mounted.push({ root, container });
  let getStore: () => DaybookState = () => initial;
  await act(async () => {
    root.render(
      <Harness
        initial={initial}
        failWrites={options.failWrites}
        onStore={(read) => {
          getStore = read;
        }}
      >
        {options.classic ? <BabyDialog open onClose={() => undefined} /> : <SkyShell />}
      </Harness>,
    );
  });
  return { container, root, getStore: () => getStore() };
}

async function click(target: Element | null) {
  assert.ok(target);
  await act(async () => {
    (target as HTMLElement).click();
  });
}

async function type(target: Element | null, value: string) {
  assert.ok(target);
  const setter = Object.getOwnPropertyDescriptor(
    dom.window.HTMLInputElement.prototype,
    "value",
  )?.set;
  assert.ok(setter);
  await act(async () => {
    setter.call(target, value);
    target.dispatchEvent(new dom.window.Event("input", { bubbles: true }) as unknown as Event);
  });
}

async function openBaby(container: HTMLElement) {
  await click(container.querySelector("button.sky-av"));
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
  assert.ok(dialog);
  return dialog;
}

const isaac: DaybookState = {
  ...emptyState(),
  baby: { name: "Isaac", birthDate: "2026-04-28" },
};

test("the avatar opens a Sky sheet with a title, an age line and labeled fields", async () => {
  const { container } = await mount(isaac);
  const dialog = await openBaby(container);
  const title = dialog.querySelector("h2");
  assert.equal(title?.textContent, "Bebé");
  assert.equal(dialog.getAttribute("aria-labelledby"), title?.id);
  assert.match(dialog.textContent ?? "", /5 meses e 0 dias · semana 22/);
  // The sheet lives inside the Sky page, so the sky classes and tokens apply to it.
  assert.ok(container.querySelector("main[data-app=sky]")?.contains(dialog));
  assert.ok(dialog.classList.contains("sky-sheet"));
  const name = dialog.querySelector<HTMLInputElement>("#sky-baby-name");
  assert.equal(name?.value, "Isaac");
  assert.equal(dialog.querySelector('label[for="sky-baby-name"]')?.textContent, "Nome");
  const birth = dialog.querySelector<HTMLInputElement>("#daybook-baby-birth");
  assert.equal(birth?.value, "2026-04-28");
  assert.match(
    dialog.querySelector('label[for="daybook-baby-birth"]')?.textContent ?? "",
    /Data de nascimento.*28 abr\. 2026/,
  );
});

test("the close button has a localized name and does not sit over a field", async () => {
  const pt = await mount(isaac);
  const ptDialog = await openBaby(pt.container);
  const ptClose = ptDialog.querySelector<HTMLElement>('button[aria-label="Fechar"]');
  assert.ok(ptClose);
  assert.ok(ptDialog.querySelector(".sky-baby-head")?.contains(ptClose));
  assert.equal(ptDialog.querySelector("form")?.contains(ptClose), false);
  await click(ptClose);
  assert.ok(document.querySelector('[role="dialog"]') === null);

  const en = await mount({ ...isaac, locale: "en" });
  const enDialog = await openBaby(en.container);
  assert.equal(enDialog.querySelector("h2")?.textContent, "Baby");
  assert.ok(enDialog.querySelector('button[aria-label="Close"]'));
  assert.match(enDialog.textContent ?? "", /Birth date/);
  assert.match(enDialog.textContent ?? "", /5 months 0 days · week 22/);
  assert.equal(enDialog.querySelector('label[for="sky-baby-name"]')?.textContent, "Name");
});

test("Escape closes the sheet", async () => {
  const { container } = await mount(isaac);
  await openBaby(container);
  await act(async () => {
    document.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event,
    );
  });
  assert.ok(document.querySelector('[role="dialog"]') === null);
});

test("Guardar saves the name and the birth date and closes the sheet", async () => {
  const { container, getStore } = await mount({
    ...emptyState(),
    baby: { name: "", birthDate: null },
  });
  const dialog = await openBaby(container);
  assert.ok(dialog.querySelector(".sky-baby-head p") === null);
  await type(dialog.querySelector("#sky-baby-name"), "  Isaac ");
  await type(dialog.querySelector("#daybook-baby-birth"), "2026-06-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.deepEqual(getStore().baby, { name: "Isaac", birthDate: "2026-06-01" });
  assert.ok(document.querySelector('[role="dialog"]') === null);
});

test("a birth date in the future is put back to the saved one and the sheet stays open", async () => {
  const { container, getStore } = await mount(isaac);
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#daybook-baby-birth"), "2027-01-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.deepEqual(getStore().baby, { name: "Isaac", birthDate: "2026-04-28" });
  assert.equal(
    document.querySelector<HTMLInputElement>("#daybook-baby-birth")?.value,
    "2026-04-28",
  );
  assert.ok(document.querySelector('[role="dialog"]'));
});

test("the birth date field stops at today, and a snapped-back date says why", async () => {
  const { container } = await mount(isaac);
  const dialog = await openBaby(container);
  const birth = dialog.querySelector<HTMLInputElement>("#daybook-baby-birth");
  assert.equal(birth?.getAttribute("max"), "2026-09-28");
  // The browser must not block the submit with its own bubble: the sheet explains itself.
  assert.equal(dialog.querySelector("form")?.hasAttribute("novalidate"), true);
  assert.ok(dialog.querySelector(".sky-ed-problem") === null);
  await type(birth, "2027-01-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.match(
    dialog.querySelector(".sky-ed-problem")?.textContent ?? "",
    /não pode ser no futuro/,
  );
  // Picking another date clears the explanation.
  await type(dialog.querySelector("#daybook-baby-birth"), "2026-06-01");
  assert.ok(dialog.querySelector(".sky-ed-problem") === null);
});

test("the snap-back explanation is in English too", async () => {
  const { container } = await mount({ ...isaac, locale: "en" });
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#daybook-baby-birth"), "2027-01-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.match(
    dialog.querySelector(".sky-ed-problem")?.textContent ?? "",
    /can't be in the future/,
  );
});

test("a failed write changes nothing and keeps the sheet open", async () => {
  const { container, getStore } = await mount(isaac, { failWrites: true });
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#sky-baby-name"), "Noa");
  await type(dialog.querySelector("#daybook-baby-birth"), "2026-06-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.deepEqual(getStore().baby, { name: "Isaac", birthDate: "2026-04-28" });
  const still = document.querySelector('[role="dialog"]');
  assert.ok(still);
  assert.equal(document.querySelector<HTMLInputElement>("#sky-baby-name")?.value, "Noa");
  assert.equal(
    document.querySelector<HTMLInputElement>("#daybook-baby-birth")?.value,
    "2026-06-01",
  );
});

test("the classic dialog is not the Sky sheet", async () => {
  await mount(isaac, { classic: true });
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(dialog.classList.contains("sky-sheet"), false);
  assert.ok(dialog.querySelector("#daybook-baby-birth"));
  assert.ok(dialog.querySelector("#sky-baby-name") === null);
  // The classic dialog's field and behavior are as they were: no max, no Sky message.
  assert.equal(dialog.querySelector("#daybook-baby-birth")?.hasAttribute("max"), false);
  assert.ok(dialog.querySelector(".sky-ed-problem") === null);
});
