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
import { afterEach, test, vi } from "vitest";
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AppShell } from "@/naptap/shell";
import { emptyState } from "@/naptap/storage/storage.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { LogState } from "@/naptap/domain/types.ts";
import { QUESTION_TAP_WINDOW_MS } from "@/naptap/ui/discard-question.tsx";

const nowMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

function Harness({
  initial,
  failWrites = false,
  onStore,
  children,
}: {
  initial: LogState;
  failWrites?: boolean | (() => boolean);
  onStore: (read: () => LogState, follow: (state: LogState) => void) => void;
  children: React.ReactNode;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    // follow: another tab saved, and this tab has followed it (the storage event arrived).
    onStore(
      () => storeRef.current,
      (state) => {
        storeRef.current = state;
        setStore(state);
      },
    );
  }, [onStore]);
  const api: LogApi = {
    now: nowMs,
    readNow: () => nowMs,
    ready: true,
    recovered: false,
    saveError: false,
    store,
    commit(recipe) {
      const save = (next: LogState) => {
        const fail = typeof failWrites === "function" ? failWrites() : failWrites;
        if (fail) return false;
        storeRef.current = next;
        setStore(next);
        return true;
      };
      return commitState(storeRef.current, recipe, save, new Date(nowMs)).outcome;
    },
  };
  return <LogTestProvider value={api}>{children}</LogTestProvider>;
}

// Every mounted root is torn down in afterEach, even when an assertion threw: a Base UI modal
// left open by a failed test would otherwise fight the next test's modal for focus, forever.
const mounted: { root: Root; container: HTMLElement }[] = [];

// A clock that stands still unless moved, so a double tap is two taps at one instant and
// passTapWindow moves past the question's tap window, however slow the machine is.
let clockOffset = 0;
let clockPinned = false;
const realNow = Date.now.bind(Date);
function pinClock() {
  if (clockPinned) return;
  clockPinned = true;
  const base = realNow();
  vi.spyOn(Date, "now").mockImplementation(() => base + clockOffset);
}
function passTapWindow() {
  pinClock();
  clockOffset += QUESTION_TAP_WINDOW_MS;
}

afterEach(async () => {
  vi.restoreAllMocks();
  clockOffset = 0;
  clockPinned = false;
  for (const { root, container } of mounted.splice(0)) {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  }
  document.body.replaceChildren();
});

async function mount(
  initial: LogState,
  options: { failWrites?: boolean | (() => boolean) } = {},
) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  mounted.push({ root, container });
  let getStore: () => LogState = () => initial;
  let follow: (state: LogState) => void = () => undefined;
  await act(async () => {
    root.render(
      <Harness
        initial={initial}
        failWrites={options.failWrites}
        onStore={(read, followTab) => {
          getStore = read;
          follow = followTab;
        }}
      >
        <AppShell />
      </Harness>,
    );
  });
  return {
    container,
    root,
    getStore: () => getStore(),
    followOtherTab: async (state: LogState) => {
      await act(async () => follow(state));
    },
  };
}

async function click(target: Element | null) {
  assert.ok(target);
  await act(async () => {
    (target as HTMLElement).click();
  });
}

/** A press as a browser sends it: the pointer goes down, then the click. */
async function pressWith(target: HTMLElement, pointerType: string) {
  const PointerEventCtor = dom.window.PointerEvent as unknown as typeof PointerEvent;
  await act(async () => {
    target.dispatchEvent(new PointerEventCtor("pointerdown", { bubbles: true, pointerType }));
    target.click();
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
  await click(container.querySelector("button.naptap-avatar"));
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
  assert.ok(dialog);
  return dialog;
}

const isaac: LogState = {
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
  assert.ok(dialog.classList.contains("naptap-sheet"));
  const name = dialog.querySelector<HTMLInputElement>("#sky-baby-name");
  assert.equal(name?.value, "Isaac");
  assert.equal(dialog.querySelector('label[for="sky-baby-name"]')?.textContent, "Nome");
  const birth = dialog.querySelector<HTMLInputElement>("#naptap-baby-birth");
  assert.equal(birth?.value, "2026-04-28");
  assert.match(
    dialog.querySelector('label[for="naptap-baby-birth"]')?.textContent ?? "",
    /Data de nascimento.*28 abr\. 2026/,
  );
});

test("a click on the birth date opens the calendar, not only the input's own icon", async () => {
  const { container } = await mount(isaac);
  const dialog = await openBaby(container);
  const birth = dialog.querySelector<HTMLInputElement>("#naptap-baby-birth");
  assert.ok(birth);
  const showPicker = vi.fn();
  Object.assign(birth, { showPicker });
  await click(birth);
  assert.equal(showPicker.mock.calls.length, 1);
});

test("a finger on the birth date leaves the calendar to the phone, which opens it itself", async () => {
  const { container } = await mount(isaac);
  const dialog = await openBaby(container);
  const birth = dialog.querySelector<HTMLInputElement>("#naptap-baby-birth");
  assert.ok(birth);
  const showPicker = vi.fn();
  Object.assign(birth, { showPicker });
  await pressWith(birth, "touch");
  await pressWith(birth, "pen");
  assert.equal(showPicker.mock.calls.length, 0);
  // A mouse after the finger opens it again: the last press decides.
  await pressWith(birth, "mouse");
  assert.equal(showPicker.mock.calls.length, 1);
  // A click with no press before it (a keyboard, after a finger) is not the finger's.
  await pressWith(birth, "touch");
  await click(birth);
  assert.equal(showPicker.mock.calls.length, 2);
});

test("the close button has a localized name and does not sit over a field", async () => {
  const pt = await mount(isaac);
  const ptDialog = await openBaby(pt.container);
  const ptClose = ptDialog.querySelector<HTMLElement>('button[aria-label="Fechar"]');
  assert.ok(ptClose);
  assert.ok(ptDialog.querySelector(".naptap-baby-head")?.contains(ptClose));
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
  assert.ok(dialog.querySelector(".naptap-baby-head p") === null);
  await type(dialog.querySelector("#sky-baby-name"), "  Isaac ");
  await type(dialog.querySelector("#naptap-baby-birth"), "2026-06-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.deepEqual(getStore().baby, { name: "Isaac", birthDate: "2026-06-01" });
  assert.ok(document.querySelector('[role="dialog"]') === null);
});

test("a birth date in the future is put back to the saved one and the sheet stays open", async () => {
  const { container, getStore } = await mount(isaac);
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#naptap-baby-birth"), "2027-01-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.deepEqual(getStore().baby, { name: "Isaac", birthDate: "2026-04-28" });
  assert.equal(
    document.querySelector<HTMLInputElement>("#naptap-baby-birth")?.value,
    "2026-04-28",
  );
  assert.ok(document.querySelector('[role="dialog"]'));
});

test("the birth date field stops at today, and a snapped-back date says why", async () => {
  const { container } = await mount(isaac);
  const dialog = await openBaby(container);
  const birth = dialog.querySelector<HTMLInputElement>("#naptap-baby-birth");
  assert.equal(birth?.getAttribute("max"), "2026-09-28");
  // The browser must not block the submit with its own bubble: the sheet explains itself.
  assert.equal(dialog.querySelector("form")?.hasAttribute("novalidate"), true);
  assert.ok(dialog.querySelector(".naptap-edit-problem") === null);
  await type(birth, "2027-01-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.match(
    dialog.querySelector(".naptap-edit-problem")?.textContent ?? "",
    /não pode ser no futuro/,
  );
  // Picking another date clears the explanation.
  await type(dialog.querySelector("#naptap-baby-birth"), "2026-06-01");
  assert.ok(dialog.querySelector(".naptap-edit-problem") === null);
});

test("the snap-back explanation is in English too", async () => {
  const { container } = await mount({ ...isaac, locale: "en" });
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#naptap-baby-birth"), "2027-01-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.match(
    dialog.querySelector(".naptap-edit-problem")?.textContent ?? "",
    /can't be in the future/,
  );
});

test("a failed write changes nothing and keeps the sheet open", async () => {
  const { container, getStore } = await mount(isaac, { failWrites: true });
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#sky-baby-name"), "Noa");
  await type(dialog.querySelector("#naptap-baby-birth"), "2026-06-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.deepEqual(getStore().baby, { name: "Isaac", birthDate: "2026-04-28" });
  const still = document.querySelector('[role="dialog"]');
  assert.ok(still);
  assert.equal(document.querySelector<HTMLInputElement>("#sky-baby-name")?.value, "Noa");
  assert.equal(
    document.querySelector<HTMLInputElement>("#naptap-baby-birth")?.value,
    "2026-06-01",
  );
});


async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event,
    );
  });
}

function question(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-action="discard-confirm"]');
}

test("closing with a changed name asks first; Escape goes back to the form with the change kept", async () => {
  const { container, getStore } = await mount(isaac);
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#sky-baby-name"), "Isaac Lucas");
  await click(dialog.querySelector('button[aria-label="Fechar"]'));
  assert.ok(document.querySelector('[role="dialog"]'), "the sheet stays");
  assert.match(question()?.textContent ?? "", /Alterações por guardar/);
  assert.ok(dialog.querySelector("form")?.hidden);
  passTapWindow();
  await pressEscape();
  assert.ok(question() === null);
  assert.equal(dialog.querySelector<HTMLInputElement>("#sky-baby-name")?.value, "Isaac Lucas");
  assert.equal(getStore().baby.name, "Isaac");
});

test("Descartar closes without saving, and Guardar saves and closes", async () => {
  const discard = await mount(isaac);
  const first = await openBaby(discard.container);
  await type(first.querySelector("#sky-baby-name"), "Outro");
  await pressEscape();
  await click(document.querySelector('[data-action="discard-leave"]'));
  assert.ok(document.querySelector('[role="dialog"]') === null);
  assert.equal(discard.getStore().baby.name, "Isaac");

  const keep = await mount(isaac);
  const second = await openBaby(keep.container);
  await type(second.querySelector("#sky-baby-name"), "Isaac Lucas");
  await pressEscape();
  await click(document.querySelector('[data-action="discard-save"]'));
  assert.ok(document.querySelector('[role="dialog"]') === null);
  assert.equal(keep.getStore().baby.name, "Isaac Lucas");
});

test("closing without a change, or with only spaces added, does not ask", async () => {
  const { container } = await mount(isaac);
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#sky-baby-name"), "Isaac  ");
  await pressEscape();
  assert.ok(question() === null);
  assert.ok(document.querySelector('[role="dialog"]') === null);
});

test("after Descartar, opening the sheet again shows the stored baby and no question", async () => {
  const { container } = await mount(isaac);
  const first = await openBaby(container);
  await type(first.querySelector("#sky-baby-name"), "Outro");
  await pressEscape();
  await click(document.querySelector('[data-action="discard-leave"]'));
  const again = await openBaby(container);
  assert.ok(question() === null);
  assert.equal(again.querySelector("form")?.hidden, false);
  assert.equal(again.querySelector<HTMLInputElement>("#sky-baby-name")?.value, "Isaac");
});

test("a failed Guardar from the question says so in the sheet and keeps the change", async () => {
  const { container, getStore } = await mount(isaac, { failWrites: true });
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#sky-baby-name"), "Isaac Lucas");
  await pressEscape();
  await click(document.querySelector('[data-action="discard-save"]'));
  assert.ok(question() === null);
  assert.equal(dialog.querySelector('[role="alert"]')?.textContent, "Não foi possível guardar neste telemóvel. Liberta espaço ou sai da navegação privada e tenta outra vez.");
  assert.equal(dialog.querySelector<HTMLInputElement>("#sky-baby-name")?.value, "Isaac Lucas");
  assert.equal(getStore().baby.name, "Isaac");
});

test("the bounce of a double tap on X, or a held Escape, does not undo the question", async () => {
  const { container } = await mount(isaac);
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#sky-baby-name"), "Outro");
  const close = dialog.querySelector('button[aria-label="Fechar"]');
  pinClock();
  await click(close);
  await click(close);
  assert.ok(question(), "the second tap of a double tap is ignored");
  passTapWindow();
  await act(async () => {
    document.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, repeat: true }) as unknown as Event,
    );
  });
  assert.ok(question(), "a repeated Escape from a held key is ignored");
  await click(close);
  assert.ok(question() === null, "a later tap goes back to the form");
  await click(close);
  assert.ok(question() === null, "the bounce of going back does not bring the question back");
});

test("going back from the question puts focus where it was", async () => {
  const { container } = await mount(isaac);
  const dialog = await openBaby(container);
  const input = dialog.querySelector<HTMLInputElement>("#sky-baby-name");
  await type(input, "Outro");
  input?.focus();
  await pressEscape();
  assert.ok(question());
  passTapWindow();
  await pressEscape();
  assert.equal(document.activeElement?.id, "sky-baby-name");
});

test("another tab's rename is not this sheet's change: no question, and Guardar keeps it", async () => {
  const { container, getStore, followOtherTab } = await mount(isaac);
  const dialog = await openBaby(container);
  await followOtherTab({ ...isaac, baby: { name: "Isaac Lucas", birthDate: "2026-04-28" } });
  await type(dialog.querySelector("#naptap-baby-birth"), "2026-04-27");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.deepEqual(getStore().baby, { name: "Isaac Lucas", birthDate: "2026-04-27" });

  const second = await mount(isaac);
  await openBaby(second.container);
  await second.followOtherTab({ ...isaac, baby: { name: "Isaac Lucas", birthDate: "2026-04-28" } });
  await pressEscape();
  assert.ok(question() === null);
  assert.ok(document.querySelector('[role="dialog"]') === null);
});

test("a cleared birth date is not a change Save could store, so closing does not ask", async () => {
  const { container, getStore } = await mount(isaac);
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#naptap-baby-birth"), "");
  await pressEscape();
  assert.ok(question() === null);
  assert.equal(getStore().baby.birthDate, "2026-04-28");
});

test("a field not typed in follows another tab, so an edit starts from the name stored now", async () => {
  const { container, getStore, followOtherTab } = await mount(isaac);
  const dialog = await openBaby(container);
  await followOtherTab({ ...isaac, baby: { name: "Lucas", birthDate: "2026-04-28" } });
  const input = dialog.querySelector<HTMLInputElement>("#sky-baby-name");
  assert.equal(input?.value, "Lucas");
  await type(input, "Lucas Isaac");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.equal(getStore().baby.name, "Lucas Isaac");
});

test("a failed Guardar on the form says so in the sheet", async () => {
  const { container } = await mount(isaac, { failWrites: true });
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#sky-baby-name"), "Outro");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.equal(dialog.querySelector('[role="alert"]')?.textContent, "Não foi possível guardar neste telemóvel. Liberta espaço ou sai da navegação privada e tenta outra vez.");
});

test("a new Guardar clears the last attempt's future-date notice", async () => {
  let failing = false;
  const { container } = await mount(isaac, { failWrites: () => failing });
  const dialog = await openBaby(container);
  await type(dialog.querySelector("#naptap-baby-birth"), "2027-01-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.match(dialog.querySelector('[role="alert"]')?.textContent ?? "", /futur|data/i);
  failing = true;
  await type(dialog.querySelector("#sky-baby-name"), "Outro");
  await click(dialog.querySelector('button[type="submit"]'));
  const alerts = [...dialog.querySelectorAll('[role="alert"]')].map((alert) => alert.textContent);
  assert.deepEqual(alerts, ["Não foi possível guardar neste telemóvel. Liberta espaço ou sai da navegação privada e tenta outra vez."]);
});

test("a failed Guardar from the question gives focus back to the field it came from", async () => {
  const { container } = await mount(isaac, { failWrites: true });
  const dialog = await openBaby(container);
  const input = dialog.querySelector<HTMLInputElement>("#sky-baby-name");
  await type(input, "Outro");
  input?.focus();
  await pressEscape();
  await click(document.querySelector('[data-action="discard-save"]'));
  assert.ok(dialog.querySelector('[role="alert"]'));
  assert.equal(document.activeElement?.id, "sky-baby-name");
});

test("a future date put back follows the stored date again, and is not a change to ask about", async () => {
  const { container, followOtherTab } = await mount(isaac);
  const dialog = await openBaby(container);
  const date = dialog.querySelector<HTMLInputElement>("#naptap-baby-birth");
  await type(date, "2027-01-01");
  await click(dialog.querySelector('button[type="submit"]'));
  assert.equal(date?.value, "2026-04-28");
  await followOtherTab({ ...isaac, baby: { name: "Isaac", birthDate: "2026-04-20" } });
  assert.equal(date?.value, "2026-04-20");
  await pressEscape();
  assert.ok(question() === null);
  assert.ok(document.querySelector('[role="dialog"]') === null);
});
