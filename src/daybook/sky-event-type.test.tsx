import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

import assert from "node:assert/strict";
import { test } from "vitest";
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SkyGlyphs } from "@/daybook/activity-glyph";
import { SkyShell } from "@/daybook/sky-shell";
import { t } from "@/daybook/i18n.ts";
import { emptyState } from "@/daybook/storage.ts";
import { DaybookTestProvider, type DaybookApi } from "@/daybook/store.tsx";
import type { DaybookState, EventType } from "@/daybook/types.ts";

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();

const bottle: EventType = { id: "t1", name: "Biberão", icon: "bottle", timed: false };
const bath: EventType = { id: "t2", name: "Banho", icon: "bath", timed: true };

function ReactiveSky({
  initial,
  failWrites,
  failCommitCount = failWrites ? Number.POSITIVE_INFINITY : 0,
  onStore,
}: {
  initial: DaybookState;
  failWrites?: boolean;
  failCommitCount?: number;
  onStore: (read: () => DaybookState) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  const [saveError, setSaveError] = useState(false);
  const [commitsLeftToFail, setCommitsLeftToFail] = useState(failCommitCount);
  useEffect(() => {
    onStore(() => storeRef.current);
  }, [onStore]);
  const api: DaybookApi = {
    now: nowMs,
    ready: true,
    recovered: false,
    saveError,
    showLegacyHint: false,
    store,
    commit(recipe) {
      const next = recipe(storeRef.current);
      if (next === storeRef.current) return false;
      if (commitsLeftToFail > 0) {
        setSaveError(true);
        setCommitsLeftToFail((left) => left - 1);
        return false;
      }
      storeRef.current = next;
      setStore(next);
      return true;
    },
    dismissLegacyHint: () => undefined,
  };
  return (
    <DaybookTestProvider value={api}>
      <SkyGlyphs value={true}>
        <SkyShell />
      </SkyGlyphs>
    </DaybookTestProvider>
  );
}

async function renderSky(
  state: Partial<DaybookState> = {},
  options: { failWrites?: boolean; failCommitCount?: number } = {},
) {
  const { failWrites = false, failCommitCount } = options;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let getStore: () => DaybookState = () => emptyState();
  await act(async () => {
    root.render(
      <ReactiveSky
        initial={{ ...emptyState(), ...state }}
        failWrites={failWrites}
        failCommitCount={failCommitCount}
        onStore={(read) => {
          getStore = read;
        }}
      />,
    );
  });
  return {
    container,
    getStore: () => getStore(),
    unmount: () =>
      act(async () => {
        root.unmount();
      }),
  };
}

async function click(target: Element | null) {
  assert.ok(target);
  await act(async () => {
    (target as HTMLElement).click();
  });
}

function byText(container: ParentNode, text: string): Element | null {
  return (
    [...container.querySelectorAll("button")].find(
      (item) => item.textContent?.trim() === text,
    ) ?? null
  );
}

function byLabel(container: ParentNode, label: string): Element | null {
  return container.querySelector(`button[aria-label="${label}"]`);
}

async function type(target: Element | null, value: string) {
  assert.ok(target);
  const proto =
    target instanceof dom.window.HTMLTextAreaElement
      ? dom.window.HTMLTextAreaElement.prototype
      : dom.window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  assert.ok(setter);
  await act(async () => {
    setter.call(target, value);
    target.dispatchEvent(new dom.window.Event("input", { bubbles: true }) as unknown as Event);
  });
}


function assertSkyPage(container: ParentNode) {
  assert.ok(container.querySelector('[data-testid="sky-edit"]'));
  assert.ok(container.querySelector(".daybook-logger") === null);
  assert.ok(container.querySelector('[data-logger-chrome="header"]') === null);
  assert.ok(container.querySelector("nav") === null);
}

async function waitForClose() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
}

async function openNovo(container: ParentNode, label = "Novo tipo") {
  await click(byText(container, label));
  assertSkyPage(container);
}

function nameInput(container: ParentNode): Element | null {
  return container.querySelector("#event-type-name");
}

function twelveTypes(): EventType[] {
  return Array.from({ length: 12 }, (_, index) => ({
    id: `t${index}`,
    name: `Tipo ${index}`,
    icon: "star" as const,
    timed: false,
  }));
}

test("Novo opens a Sky page, not the classic header", async () => {
  const { container, unmount } = await renderSky();
  await openNovo(container);
  assert.match(container.querySelector("h1.sky-serif")?.textContent ?? "", /Novo tipo de evento/);
  assert.ok(container.querySelector(".sky-ed-ic.sky-k-custom"));
  assert.ok(container.querySelector(".sky-glass.sky-ed-card"));
  assert.ok(container.querySelector("button.sky-btn-pri.sky-ed-save"));
  assert.ok(container.querySelector("header.bg-primary") === null);
  await unmount();
});

test("Novo from the Dia + sheet opens the same Sky page", async () => {
  const { container, unmount } = await renderSky();
  await click(container.querySelectorAll("nav button")[1] ?? null);
  await click(container.querySelector("button.sky-fab"));
  await click(byText(container, "Novo tipo"));
  assertSkyPage(container);
  assert.ok(nameInput(container));
  await unmount();
});

test("a new type is saved with its name, icon and timer, and the page closes", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openNovo(container);
  await type(nameInput(container), "  Passeio ");
  await click(byLabel(container, "Banho"));
  assert.equal(byLabel(container, "Banho")?.getAttribute("aria-pressed"), "true");
  assert.equal(byLabel(container, "Biberão")?.getAttribute("aria-pressed"), "false");
  const timer = container.querySelector('[data-action="event-type-timer"]');
  assert.equal(timer?.getAttribute("aria-checked"), "false");
  await click(timer);
  assert.equal(timer?.getAttribute("aria-checked"), "true");
  await click(byText(container, "Guardar"));
  const [saved] = getStore().eventTypes;
  assert.equal(saved.name, "Passeio");
  assert.equal(saved.icon, "bath");
  assert.equal(saved.timed, true);
  await waitForClose();
  assert.ok(container.querySelector('[data-testid="sky-edit"]') === null);
  assert.ok(byText(container, "Passeio"));
  await unmount();
});

test("an empty name cannot be saved", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openNovo(container);
  const save = byText(container, "Guardar") as HTMLButtonElement | null;
  assert.equal(save?.disabled, true);
  await click(save);
  await type(nameInput(container), "   ");
  assert.equal((byText(container, "Guardar") as HTMLButtonElement).disabled, true);
  await act(async () => {
    container
      .querySelector("form")
      ?.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event);
  });
  assert.equal(getStore().eventTypes.length, 0);
  assertSkyPage(container);
  await unmount();
});

test("a name that already exists is refused with its explanation", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle] });
  await openNovo(container);
  await type(nameInput(container), "biberão");
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Já existe um tipo/);
  assert.equal((byText(container, "Guardar") as HTMLButtonElement).disabled, true);
  assert.equal(getStore().eventTypes.length, 1);
  await unmount();
});

test("at 12 types the form gives way to the limit and nothing can be added", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: twelveTypes() });
  await openNovo(container);
  assert.match(container.textContent ?? "", /Já tem 12 tipos de evento/);
  assert.ok(nameInput(container) === null);
  assert.ok(byText(container, "Guardar") === null);
  assert.equal(getStore().eventTypes.length, 12);
  await unmount();
});

test("a failed write keeps the form open, the draft and the log unchanged", async () => {
  const { container, getStore, unmount } = await renderSky(
    { eventTypes: [bottle] },
    { failWrites: true },
  );
  await openNovo(container);
  await type(nameInput(container), "Passeio");
  await click(byLabel(container, "Estrela"));
  await click(byText(container, "Guardar"));
  assert.deepEqual(getStore().eventTypes, [bottle]);
  assertSkyPage(container);
  assert.equal((nameInput(container) as HTMLInputElement).value, "Passeio");
  assert.equal(byLabel(container, "Estrela")?.getAttribute("aria-pressed"), "true");
  assert.match(
    container.querySelector(".sky-ed-problem")?.textContent ?? "",
    new RegExp(t("pt", "notice.saveFailedRetry")),
  );
  await waitForClose();
  assertSkyPage(container);
  await unmount();
});

test("after a failed save, removing a type clears the form retry notice", async () => {
  const { container, getStore, unmount } = await renderSky(
    { eventTypes: [bottle, bath] },
    { failCommitCount: 1 },
  );
  await openNovo(container);
  await type(nameInput(container), "Passeio");
  await click(byText(container, "Guardar"));
  assert.match(
    container.querySelector(".sky-ed-problem")?.textContent ?? "",
    new RegExp(t("pt", "notice.saveFailedRetry")),
  );
  await click(byLabel(container, "Remover Banho"));
  await click(container.querySelector('[data-action="delete-remove"]'));
  assert.deepEqual(getStore().eventTypes, [bottle]);
  assert.ok(container.querySelector(".sky-ed-problem") === null);
  await unmount();
});

test("leaving with a typed name asks first, and Descartar writes nothing", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openNovo(container);
  await click(byLabel(container, "Voltar"));
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  assertSkyPage(container);
  await waitForClose();
  assert.ok(container.querySelector('[data-testid="sky-edit"]') === null);
  await openNovo(container);
  await type(nameInput(container), "Passeio");
  await click(byLabel(container, "Voltar"));
  assert.ok(container.querySelector('[data-action="discard-confirm"]'));
  await click(container.querySelector('[data-action="discard-leave"]'));
  await waitForClose();
  assert.ok(container.querySelector('[data-testid="sky-edit"]') === null);
  assert.equal(getStore().eventTypes.length, 0);
  await unmount();
});

test("a listed type is removed after a confirm, and Manter keeps it", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle, bath] });
  await openNovo(container);
  assert.equal(container.querySelectorAll(".sky-et-item").length, 2);
  await click(byLabel(container, "Remover Banho"));
  assert.ok(container.querySelector('[data-action="delete-confirm"]'));
  // Removing a type also deletes its entries, so Manter is the strong button.
  assert.ok(container.querySelector('[data-action="delete-keep"]')?.classList.contains("sky-btn-pri"));
  assert.equal(
    container.querySelector('[data-action="delete-remove"]')?.classList.contains("sky-btn-pri"),
    false,
  );
  await click(container.querySelector('[data-action="delete-keep"]'));
  assert.equal(getStore().eventTypes.length, 2);
  await click(byLabel(container, "Remover Banho"));
  await click(container.querySelector('[data-action="delete-remove"]'));
  assert.deepEqual(getStore().eventTypes, [bottle]);
  assertSkyPage(container);
  assert.equal(container.querySelectorAll(".sky-et-item").length, 1);
  await unmount();
});

test("the page is complete in English", async () => {
  const { container, getStore, unmount } = await renderSky({ locale: "en", eventTypes: [bath] });
  await openNovo(container, "New type");
  const text = container.textContent ?? "";
  assert.match(text, /New event type/);
  assert.match(text, /Name/);
  assert.match(text, /Icon/);
  assert.match(text, /Needs a timer/);
  assert.match(text, /Your types/);
  assert.ok(byLabel(container, "Bottle"));
  assert.ok(byLabel(container, "Spark"));
  assert.ok(byLabel(container, "Remove Banho"));
  assert.ok(byText(container, "Save"));
  await type(nameInput(container), "Walk");
  await click(byLabel(container, "Spark"));
  await click(byText(container, "Save"));
  const added = getStore().eventTypes.find((item) => item.name === "Walk");
  assert.equal(added?.icon, "spark");
  assert.equal(t("en", "eventType.iconLabel"), "Icon");
  await unmount();
});

test("Guardar docks at the bottom while the types already defined scroll above it", async () => {
  const { container, unmount } = await renderSky({
    eventTypes: [{ id: "t1", name: "Biberão", icon: "bottle", timed: false }],
  });
  await openNovo(container);
  const dock = container.querySelector(".sky-ed-dock");
  assert.ok(dock);
  assert.ok(dock.querySelector("button.sky-ed-save"));
  assert.ok(container.querySelector('.sky-ed-top button[aria-label="Voltar"]'));
  assert.ok(container.querySelector(".sky-ed-body .sky-et-list"));
  assert.ok(dock.querySelector(".sky-et-remove") === null);
  await unmount();
});
