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
import { AppShell } from "@/naptap/shell";
import { t } from "@/naptap/i18n.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { LogState, EventType } from "@/naptap/domain/types.ts";

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();

const bottle: EventType = { id: "t1", name: "Biberão", icon: "bottle", timed: false };
const bath: EventType = { id: "t2", name: "Banho", icon: "bath", timed: true };

function ReactiveSky({
  initial,
  failWrites,
  failCommitCount = failWrites ? Number.POSITIVE_INFINITY : 0,
  onStore,
}: {
  initial: LogState;
  failWrites?: boolean;
  failCommitCount?: number;
  onStore: (read: () => LogState, write: (next: LogState) => void) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  const [saveError, setSaveError] = useState(false);
  const [commitsLeftToFail, setCommitsLeftToFail] = useState(failCommitCount);
  useEffect(() => {
    onStore(
      () => storeRef.current,
      (next) => {
        storeRef.current = next;
        setStore(next);
      },
    );
  }, [onStore]);
  const api: LogApi = {
    now: nowMs,
    readNow: () => nowMs,
    ready: true,
    recovered: false,
    saveError,
    store,
    commit(recipe) {
      const save = (next: LogState) => {
        if (commitsLeftToFail > 0) {
          setSaveError(true);
          setCommitsLeftToFail((left) => left - 1);
          return false;
        }
        storeRef.current = next;
        setStore(next);
        return true;
      };
      return commitState(storeRef.current, recipe, save, new Date(nowMs)).outcome;
    },
  };
  return (
    <LogTestProvider value={api}>
      <AppShell />
    </LogTestProvider>
  );
}

async function renderSky(
  state: Partial<LogState> = {},
  options: { failWrites?: boolean; failCommitCount?: number } = {},
) {
  const { failWrites = false, failCommitCount } = options;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let getStore: () => LogState = () => emptyState();
  let setStoreFromOtherTab: (next: LogState) => void = () => {};
  await act(async () => {
    root.render(
      <ReactiveSky
        initial={{ ...emptyState(), ...state }}
        failWrites={failWrites}
        failCommitCount={failCommitCount}
        onStore={(read, write) => {
          getStore = read;
          setStoreFromOtherTab = write;
        }}
      />,
    );
  });
  return {
    container,
    getStore: () => getStore(),
    /** A save made in another tab: the store changes under the open page. */
    otherTab: (change: (state: LogState) => LogState) =>
      act(async () => {
        setStoreFromOtherTab(change(getStore()));
      }),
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
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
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

/** Opens the Ícone or Cor sheet and taps a choice in it, which closes the sheet. */
async function pick(container: ParentNode, row: "icon" | "color", label: string) {
  await click(container.querySelector(`[data-action="event-type-${row}"]`));
  const sheet = container.querySelector(`[data-action="event-${row}-sheet"]`);
  assert.ok(sheet, `${row} sheet`);
  await click(byLabel(sheet, label));
  assert.ok(container.querySelector(`[data-action="event-${row}-sheet"]`) === null);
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

test("Novo opens the event-type page", async () => {
  const { container, unmount } = await renderSky();
  await openNovo(container);
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Novo tipo de evento/);
  assert.ok(container.querySelector(".naptap-edit-icon.naptap-kind-custom"));
  assert.ok(container.querySelector(".naptap-glass.naptap-edit-card"));
  assert.ok(container.querySelector("button.naptap-button-primary.naptap-edit-save"));
  await unmount();
});

test("Novo from the Dia + sheet opens the same Sky page", async () => {
  const { container, unmount } = await renderSky();
  await click(container.querySelectorAll("nav button")[1] ?? null);
  await click(container.querySelector("button.naptap-fab"));
  await click(byText(container, "Novo tipo"));
  assertSkyPage(container);
  assert.ok(nameInput(container));
  await unmount();
});

test("a new type is saved with its name, icon and timer, and the page closes", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openNovo(container);
  await type(nameInput(container), "  Passeio ");
  assert.ok(byLabel(container, "Banho") === null);
  await pick(container, "icon", "Banho");
  assert.match(container.querySelector('[data-action="event-type-icon"]')?.textContent ?? "", /Banho/);
  await click(container.querySelector('[data-action="event-type-icon"]'));
  assert.equal(byLabel(container, "Banho")?.getAttribute("aria-pressed"), "true");
  assert.equal(byLabel(container, "Biberão")?.getAttribute("aria-pressed"), "false");
  await act(async () => {
    document.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape" }) as unknown as Event);
  });
  assert.ok(container.querySelector('[data-action="event-icon-sheet"]') === null);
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
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null);
  assert.ok(byText(container, "Passeio"));
  await unmount();
});

test("Escape on the Ícone or Cor sheet closes the sheet and leaves the page and its name alone", async () => {
  const { container, unmount } = await renderSky();
  await openNovo(container);
  const escape = async () => {
    const target = document.activeElement ?? document.body;
    await act(async () => {
      target.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event,
      );
    });
  };
  // An empty name: Back would close the page.
  await click(container.querySelector('[data-action="event-type-icon"]'));
  await escape();
  assert.ok(container.querySelector('[data-action="event-icon-sheet"]') === null);
  assertSkyPage(container);
  // A typed name: Back would ask to discard it.
  await type(nameInput(container), "Passeio");
  await click(container.querySelector('[data-action="event-type-color"]'));
  await escape();
  assert.ok(container.querySelector('[data-action="event-color-sheet"]') === null);
  assert.ok(container.querySelector('[role="alertdialog"]') === null);
  assertSkyPage(container);
  assert.equal((nameInput(container) as HTMLInputElement | null)?.value, "Passeio");
  // With no sheet open, Escape is Back again.
  await escape();
  assert.ok(container.querySelector('[role="alertdialog"]'));
  await unmount();
});

test("a chosen colour is saved with the type and tints the page, Início and Dia", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openNovo(container);
  assert.match(container.querySelector('[data-action="event-type-color"]')?.textContent ?? "", /Branco/);
  assert.ok(container.querySelector(".naptap-edit-icon.naptap-kind-custom:not([class*='naptap-color-'])"));
  await type(nameInput(container), "Passeio");
  await click(container.querySelector('[data-action="event-type-color"]'));
  assert.equal(byLabel(container, "Branco")?.getAttribute("aria-pressed"), "true");
  await click(byLabel(container, "Verde"));
  assert.match(container.querySelector('[data-action="event-type-color"]')?.textContent ?? "", /Verde/);
  assert.ok(container.querySelector(".naptap-edit-icon.naptap-kind-custom.naptap-color-green"));
  await click(byText(container, "Guardar"));
  const [saved] = getStore().eventTypes;
  assert.equal(saved.color, "green");
  await waitForClose();
  assert.ok(container.querySelector("button.naptap-circle.naptap-kind-custom.naptap-color-green"));
  await unmount();
});

test("a type left white is stored without a colour, as types were before", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openNovo(container);
  await type(nameInput(container), "Passeio");
  await pick(container, "color", "Vermelho");
  await pick(container, "color", "Branco");
  await click(byText(container, "Guardar"));
  const [saved] = getStore().eventTypes;
  assert.equal("color" in saved, false);
  await unmount();
});

test("the colour sheet holds the neutrals and every hue in three shades, and amount is saved on the type", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openNovo(container);
  await click(container.querySelector('[data-action="event-type-color"]'));
  assert.equal(container.querySelectorAll('[data-action="event-color-sheet"] button').length, 60);
  assert.ok(byLabel(container, "Ardósia"));
  assert.ok(byLabel(container, "Coral forte"));
  await click(byLabel(container, "Branco"));
  await type(nameInput(container), "Passeio");
  await pick(container, "color", "Turquesa claro");
  const amount = container.querySelector('[data-action="event-type-amount"]');
  assert.match(amount?.textContent ?? "", /Montante/);
  assert.equal(amount?.getAttribute("aria-checked"), "false");
  await click(amount);
  assert.equal(amount?.getAttribute("aria-checked"), "true");
  assert.ok(container.querySelector(".naptap-edit-icon.naptap-color-turquoise-light"));
  await click(byText(container, "Guardar"));
  assert.equal(getStore().eventTypes[0]?.color, "turquoise-light");
  assert.equal(getStore().eventTypes[0]?.amount, true);
  await unmount();
});

test("the list of types shows each type in its colour", async () => {
  const { container, unmount } = await renderSky({
    eventTypes: [bottle, { ...bath, color: "violet" }],
  });
  await openNovo(container);
  const tiles = [...container.querySelectorAll(".naptap-event-type-tile")];
  assert.equal(tiles.length, 2);
  assert.equal(tiles[0]?.className, "naptap-event-type-tile");
  assert.equal(tiles[1]?.className, "naptap-event-type-tile naptap-color-violet");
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
  await pick(container, "icon", "Estrela");
  await click(byText(container, "Guardar"));
  assert.deepEqual(getStore().eventTypes, [bottle]);
  assertSkyPage(container);
  assert.equal((nameInput(container) as HTMLInputElement).value, "Passeio");
  assert.match(container.querySelector('[data-action="event-type-icon"]')?.textContent ?? "", /Estrela/);
  assert.match(
    container.querySelector(".naptap-edit-problem")?.textContent ?? "",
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
    container.querySelector(".naptap-edit-problem")?.textContent ?? "",
    new RegExp(t("pt", "notice.saveFailedRetry")),
  );
  await click(byLabel(container, "Remover Banho"));
  await click(container.querySelector('[data-action="delete-remove"]'));
  assert.deepEqual(getStore().eventTypes, [bottle]);
  assert.ok(container.querySelector(".naptap-edit-problem") === null);
  await unmount();
});

test("leaving with a typed name asks first, and Descartar writes nothing", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openNovo(container);
  await click(byLabel(container, "Voltar"));
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  assertSkyPage(container);
  await waitForClose();
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null);
  await openNovo(container);
  await type(nameInput(container), "Passeio");
  await click(byLabel(container, "Voltar"));
  assert.ok(container.querySelector('[data-action="discard-confirm"]'));
  await click(container.querySelector('[data-action="discard-leave"]'));
  await waitForClose();
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null);
  assert.equal(getStore().eventTypes.length, 0);
  await unmount();
});

test("a listed type is removed after a confirm, and Manter keeps it", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle, bath] });
  await openNovo(container);
  assert.equal(container.querySelectorAll(".naptap-event-type-item").length, 2);
  await click(byLabel(container, "Remover Banho"));
  assert.ok(container.querySelector('[data-action="delete-confirm"]'));
  // Removing a type also deletes its entries, so Manter is the strong button.
  assert.ok(container.querySelector('[data-action="delete-keep"]')?.classList.contains("naptap-button-primary"));
  assert.equal(
    container.querySelector('[data-action="delete-remove"]')?.classList.contains("naptap-button-primary"),
    false,
  );
  await click(container.querySelector('[data-action="delete-keep"]'));
  assert.equal(getStore().eventTypes.length, 2);
  await click(byLabel(container, "Remover Banho"));
  await click(container.querySelector('[data-action="delete-remove"]'));
  assert.deepEqual(getStore().eventTypes, [bottle]);
  assertSkyPage(container);
  assert.equal(container.querySelectorAll(".naptap-event-type-item").length, 1);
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
  assert.match(text, /Colour/);
  assert.match(text, /Amount/);
  assert.match(text, /Your types/);
  assert.ok(byLabel(container, "Remove Banho"));
  assert.ok(byText(container, "Save"));
  await click(container.querySelector('[data-action="event-type-color"]'));
  assert.match(container.textContent ?? "", /Choose a colour/);
  assert.ok(byLabel(container, "Amber"));
  await click(byLabel(container, "Light turquoise"));
  await click(container.querySelector('[data-action="event-type-icon"]'));
  assert.match(container.textContent ?? "", /Choose an icon/);
  assert.ok(byLabel(container, "Bottle"));
  await click(byLabel(container, "Spark"));
  await type(nameInput(container), "Walk");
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
  const dock = container.querySelector(".naptap-edit-dock");
  assert.ok(dock);
  assert.ok(dock.querySelector("button.naptap-edit-save"));
  assert.ok(container.querySelector('.naptap-edit-top button[aria-label="Voltar"]'));
  assert.ok(container.querySelector(".naptap-edit-body .naptap-event-type-list"));
  assert.ok(dock.querySelector(".naptap-event-type-remove") === null);
  await unmount();
});

test("a listed type opens in the form, every field can change, and Guardar comes back to Novo", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle, bath] });
  await openNovo(container);
  await click(byLabel(container, "Editar Biberão"));
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Editar tipo de evento/);
  assert.equal((nameInput(container) as HTMLInputElement).value, "Biberão");
  // Editing shows the type alone; the list waits for Novo.
  assert.equal(container.querySelectorAll(".naptap-event-type-item").length, 0);
  await type(nameInput(container), "Leite");
  await pick(container, "icon", "Banho");
  await pick(container, "color", "Azul");
  await click(container.querySelector('[data-action="event-type-amount"]'));
  await click(byText(container, "Guardar"));
  assert.deepEqual(getStore().eventTypes[0], {
    id: "t1",
    name: "Leite",
    icon: "bath",
    color: "blue",
    amount: true,
    timed: false,
  });
  assertSkyPage(container);
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Novo tipo de evento/);
  assert.equal((nameInput(container) as HTMLInputElement).value, "");
  assert.ok(byLabel(container, "Editar Leite"));
  await unmount();
});

test("editing refuses another type's name, and Voltar with no change leaves without asking", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle, bath] });
  await openNovo(container);
  await click(byLabel(container, "Editar Biberão"));
  await type(nameInput(container), "banho");
  assert.match(container.textContent ?? "", /Já existe um tipo com este nome/);
  assert.ok((byText(container, "Guardar") as HTMLButtonElement).disabled);
  await type(nameInput(container), "Biberão");
  await click(container.querySelector('[data-action="back"]'));
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Novo tipo de evento/);
  assert.deepEqual(getStore().eventTypes, [bottle, bath]);
  await unmount();
});

test("turning the timer on keeps the logged entries as they are, without asking", async () => {
  const at = new Date(nowMs - 3600_000).toISOString();
  const entry = { id: "e1", kind: "custom" as const, mode: "instant" as const, typeId: "t1", at, note: "" };
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle], entries: [entry] });
  await openNovo(container);
  await click(byLabel(container, "Editar Biberão"));
  await click(container.querySelector('[data-action="event-type-timer"]'));
  await click(byText(container, "Guardar"));
  assert.ok(container.querySelector('[data-action="event-type-rewrite-confirm"]') === null);
  assert.equal(getStore().eventTypes[0]?.timed, true);
  assert.deepEqual(getStore().entries, [entry]);
  await unmount();
});

test("turning Montante off asks first when entries carry an amount; Voltar and Escape write nothing", async () => {
  const at = new Date(nowMs - 3600_000).toISOString();
  const withAmount: EventType = { ...bottle, amount: true };
  const entry = {
    id: "e1",
    kind: "custom" as const,
    mode: "instant" as const,
    typeId: "t1",
    at,
    amount: { value: 90, unit: "ml" as const },
    note: "",
  };
  const { container, getStore, unmount } = await renderSky({ eventTypes: [withAmount], entries: [entry] });
  await openNovo(container);
  await click(byLabel(container, "Editar Biberão"));
  await click(container.querySelector('[data-action="event-type-amount"]'));
  await click(byText(container, "Guardar"));
  const sheet = container.querySelector('[data-action="event-type-rewrite-confirm"]');
  assert.ok(sheet);
  assert.match(sheet.textContent ?? "", /Guardar e apagar o montante de 1 registo deste tipo/);
  assert.ok(container.querySelector('[role="alert"]') === null);
  await click(container.querySelector('[data-action="event-type-rewrite-cancel"]'));
  assert.deepEqual(getStore().entries, [entry]);
  // Escape answers the sheet only: the form under it stays, with no discard question.
  await click(byText(container, "Guardar"));
  await act(async () => {
    document.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event);
  });
  assert.ok(container.querySelector('[data-action="event-type-rewrite-confirm"]') === null);
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Editar tipo de evento/);
  await click(byText(container, "Guardar"));
  await click(container.querySelector('[data-action="event-type-rewrite-ok"]'));
  assert.equal("amount" in (getStore().eventTypes[0] ?? {}), false);
  const [saved] = getStore().entries;
  assert.ok(saved && !("amount" in saved));
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Novo tipo de evento/);
  await unmount();
});

test("the timer of a type that is running cannot be turned off", async () => {
  const startedAt = new Date(nowMs - 600_000).toISOString();
  const running = {
    id: "e1",
    kind: "custom" as const,
    mode: "timer" as const,
    typeId: "t2",
    startedAt,
    endedAt: null,
    note: "",
  };
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bath], entries: [running] });
  await openNovo(container);
  await click(byLabel(container, "Editar Banho"));
  await click(container.querySelector('[data-action="event-type-timer"]'));
  assert.match(container.textContent ?? "", /Pare o temporizador deste tipo/);
  assert.ok((byText(container, "Guardar") as HTMLButtonElement).disabled);
  assert.deepEqual(getStore().eventTypes, [bath]);
  await unmount();
});

test("a type opened to edit can be removed from the trash, and the page comes back to Novo", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle, bath] });
  await openNovo(container);
  await click(byLabel(container, "Editar Banho"));
  await click(container.querySelector('[data-action="trash"]'));
  assert.match(container.textContent ?? "", /Remover este tipo e os seus registos/);
  await click(container.querySelector('[data-action="delete-remove"]'));
  assert.deepEqual(getStore().eventTypes, [bottle]);
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Novo tipo de evento/);
  await unmount();
});

test("editing is open at the 12-type limit", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: twelveTypes() });
  await openNovo(container);
  await click(byLabel(container, "Editar Tipo 3"));
  await type(nameInput(container), "Banho");
  await click(byText(container, "Guardar"));
  assert.equal(getStore().eventTypes[3]?.name, "Banho");
  await unmount();
});

test("opening a listed type while the new type has a name asks first, and Voltar keeps the draft", async () => {
  const { container, unmount } = await renderSky({ eventTypes: [bottle] });
  await openNovo(container);
  await type(nameInput(container), "Passeio");
  await click(byLabel(container, "Editar Biberão"));
  assert.ok(container.querySelector('[data-action="event-type-open-confirm"]'));
  await click(container.querySelector('[data-action="event-type-open-cancel"]'));
  assert.equal((nameInput(container) as HTMLInputElement).value, "Passeio");
  await click(byLabel(container, "Editar Biberão"));
  await click(container.querySelector('[data-action="event-type-open-ok"]'));
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Editar tipo de evento/);
  assert.equal((nameInput(container) as HTMLInputElement).value, "Biberão");
  await unmount();
});

test("with a timer running, the discard sheet's Guardar does not ask about amounts", async () => {
  const startedAt = new Date(nowMs - 600_000).toISOString();
  const withAmount: EventType = { ...bath, amount: true };
  const running = {
    id: "e1",
    kind: "custom" as const,
    mode: "timer" as const,
    typeId: "t2",
    startedAt,
    endedAt: null,
    amount: { value: 1, unit: "ml" as const },
    note: "",
  };
  const { container, getStore, unmount } = await renderSky({ eventTypes: [withAmount], entries: [running] });
  await openNovo(container);
  await click(byLabel(container, "Editar Banho"));
  await click(container.querySelector('[data-action="event-type-amount"]'));
  await click(container.querySelector('[data-action="event-type-timer"]'));
  await click(container.querySelector('[data-action="back"]'));
  await click(container.querySelector('[data-action="discard-save"]'));
  assert.ok(container.querySelector('[data-action="event-type-rewrite-confirm"]') === null);
  assert.match(container.textContent ?? "", /Pare o temporizador deste tipo/);
  assert.deepEqual(getStore().eventTypes, [withAmount]);
  assert.deepEqual(getStore().entries, [running]);
  await unmount();
});

test("the discard sheet's Guardar with an empty name raises no save-failed notice", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle] });
  await openNovo(container);
  await click(byLabel(container, "Editar Biberão"));
  await type(nameInput(container), "");
  await click(container.querySelector('[data-action="back"]'));
  await click(container.querySelector('[data-action="discard-save"]'));
  assert.ok(container.querySelector('[role="alert"]') === null);
  assert.deepEqual(getStore().eventTypes, [bottle]);
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Editar tipo de evento/);
  await unmount();
});

test("another tab's rename is not written back by an edit that left the name alone", async () => {
  const { container, getStore, otherTab, unmount } = await renderSky({ eventTypes: [bottle, bath] });
  await openNovo(container);
  await click(byLabel(container, "Editar Biberão"));
  await otherTab((state) => ({
    ...state,
    eventTypes: state.eventTypes.map((item) => (item.id === "t1" ? { ...item, name: "Leite" } : item)),
  }));
  // Nothing changed here, so Voltar leaves without asking and writes nothing.
  await click(container.querySelector('[data-action="back"]'));
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  assert.equal(getStore().eventTypes[0]?.name, "Leite");
  // A change here (the icon) goes over the stored name, not the one the form opened with.
  await click(byLabel(container, "Editar Leite"));
  await otherTab((state) => ({
    ...state,
    eventTypes: state.eventTypes.map((item) => (item.id === "t1" ? { ...item, name: "Leite 2" } : item)),
  }));
  await pick(container, "icon", "Banho");
  await click(byText(container, "Guardar"));
  assert.deepEqual(getStore().eventTypes[0], { id: "t1", name: "Leite 2", icon: "bath", timed: false });
  await unmount();
});

test("a timer started in another tab while the Montante question is open stops its Guardar", async () => {
  const at = new Date(nowMs - 3600_000).toISOString();
  const withAmount: EventType = { ...bath, amount: true };
  const entry = {
    id: "e1",
    kind: "custom" as const,
    mode: "timer" as const,
    typeId: "t2",
    startedAt: at,
    endedAt: at,
    amount: { value: 90, unit: "ml" as const },
    note: "",
  };
  const { container, getStore, otherTab, unmount } = await renderSky({
    eventTypes: [withAmount],
    entries: [entry],
  });
  await openNovo(container);
  await click(byLabel(container, "Editar Banho"));
  await click(container.querySelector('[data-action="event-type-amount"]'));
  await click(container.querySelector('[data-action="event-type-timer"]'));
  await click(byText(container, "Guardar"));
  assert.ok(container.querySelector('[data-action="event-type-rewrite-confirm"]'));
  const running = { ...entry, id: "e2", startedAt: new Date(nowMs - 60_000).toISOString(), endedAt: null };
  await otherTab((state) => ({ ...state, entries: [...state.entries, running] }));
  await click(container.querySelector('[data-action="event-type-rewrite-ok"]'));
  assert.deepEqual(getStore().eventTypes, [withAmount]);
  assert.deepEqual(getStore().entries, [entry, running]);
  assert.match(container.querySelector("h1.naptap-serif")?.textContent ?? "", /Editar tipo de evento/);
  await unmount();
});
