import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

import { readFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { test } from "vitest";
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AccountScreen } from "@/daybook/account-screen";
import { SkyShell } from "@/daybook/sky-shell";
import { emptyState } from "@/daybook/storage.ts";
import { DaybookTestProvider, type DaybookApi } from "@/daybook/store.tsx";
import type { DaybookEntry, DaybookState } from "@/daybook/types.ts";
import { renderToStaticMarkup } from "react-dom/server";

const style = document.createElement("style");
style.textContent =
  readFileSync(path.join(process.cwd(), "src/daybook/daybook.css"), "utf8") +
  readFileSync(path.join(process.cwd(), "src/daybook/sky.css"), "utf8");
document.head.appendChild(style);

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();

function sleepEntry(id: string, start: Date, end: Date): DaybookEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end.toISOString(),
    note: "",
  };
}

function Reactive({ initial }: { initial: DaybookState }) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  const api: DaybookApi = {
    now: nowMs,
    ready: true,
    recovered: false,
    saveError: false,
    showLegacyHint: false,
    store,
    commit(recipe) {
      const next = recipe(storeRef.current);
      if (next === storeRef.current) return false;
      storeRef.current = next;
      setStore(next);
      return true;
    },
    dismissLegacyHint: () => undefined,
  };
  return (
    <DaybookTestProvider value={api}>
      <SkyShell />
    </DaybookTestProvider>
  );
}

async function renderSky(initial: DaybookState): Promise<{ container: HTMLDivElement; root: Root }> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<Reactive initial={initial} />);
  });
  return { container, root };
}

function navButtons(container: ParentNode): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>("nav button")];
}

function byText(container: ParentNode, selector: string, text: string): HTMLElement {
  const found = [...container.querySelectorAll<HTMLElement>(selector)].find(
    (item) => item.textContent?.trim() === text,
  );
  assert.ok(found, `no ${selector} with text ${text}`);
  return found;
}

async function click(target: HTMLElement) {
  await act(async () => {
    target.click();
  });
}

// The one small button in Dia's top row. It is named for the view it opens.
function viewSwitch(container: ParentNode): HTMLElement {
  const button = container.querySelector<HTMLElement>('[data-testid="sky-view-switch"]');
  assert.ok(button);
  return button;
}

test("the bottom nav has three tabs, Hoje, Dia and Conta, and opens on Hoje", async () => {
  const { container, root } = await renderSky(emptyState());
  const buttons = navButtons(container);
  assert.deepEqual(
    buttons.map((button) => button.textContent?.trim()),
    ["Hoje", "Dia", "Conta"],
  );
  assert.equal(
    container.querySelector('nav button[aria-current="page"]')?.textContent?.trim(),
    "Hoje",
  );
  const first = buttons[0];
  assert.equal(getComputedStyle(first).whiteSpace, "nowrap");
  assert.equal(getComputedStyle(first).height, "46px");
  await act(async () => {
    root.unmount();
  });
});

test("the nav names follow the language", async () => {
  const { container, root } = await renderSky({ ...emptyState(), locale: "en" });
  assert.deepEqual(
    navButtons(container).map((button) => button.textContent?.trim()),
    ["Today", "Day", "Account"],
  );
  await act(async () => {
    root.unmount();
  });
});

test("the tab bar is a named navigation, in both languages", async () => {
  const pt = await renderSky(emptyState());
  assert.equal(
    pt.container.querySelector("nav.sky-nav")?.getAttribute("aria-label"),
    "Navegação principal",
  );
  await act(async () => {
    pt.root.unmount();
  });
  const en = await renderSky({ ...emptyState(), locale: "en" });
  assert.equal(
    en.container.querySelector("nav.sky-nav")?.getAttribute("aria-label"),
    "Main navigation",
  );
  await act(async () => {
    en.root.unmount();
  });
});

test("Dia switches between the journal and the week list, and Dia stays current", async () => {
  const entries = [
    sleepEntry("s1", new Date(2026, 8, 27, 20, 0, 0), new Date(2026, 8, 27, 21, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await click(byText(container, "nav button", "Dia"));
  assert.ok(container.querySelector('[data-testid="sky-track"]'));
  // On the journal the button opens Semana.
  assert.equal(viewSwitch(container).getAttribute("aria-label"), "Semana");

  await click(viewSwitch(container));
  assert.ok(container.querySelector('[data-testid="sky-timeline"]'));
  assert.ok(container.querySelector('[data-testid="sky-track"]') === null);
  assert.ok(container.querySelector('[data-day="2026-09-27"]'));
  assert.equal(
    container.querySelector('nav button[aria-current="page"]')?.textContent?.trim(),
    "Dia",
  );
  // On the week list the same button opens Diário.
  assert.equal(viewSwitch(container).getAttribute("aria-label"), "Diário");

  // Leaving Dia and coming back keeps the view.
  await click(byText(container, "nav button", "Hoje"));
  await click(byText(container, "nav button", "Dia"));
  assert.ok(container.querySelector('[data-testid="sky-timeline"]'));

  await click(viewSwitch(container));
  assert.ok(container.querySelector('[data-testid="sky-track"]'));
  await act(async () => {
    root.unmount();
  });
});

test("the week list shows its date in the app's language, not the browser's", async () => {
  const { container, root } = await renderSky(emptyState());
  await click(byText(container, "nav button", "Dia"));
  await click(viewSwitch(container));
  const label = container.querySelector(".sky-wk-date span");
  assert.ok(label);
  assert.match(label.textContent ?? "", /^Hoje, /);
  assert.doesNotMatch(label.textContent ?? "", /\d\/\d/);
  const input = container.querySelector<HTMLInputElement>('input[data-action="timeline-day"]');
  assert.ok(input);
  assert.equal(input.getAttribute("aria-label"), label.textContent);
  await act(async () => {
    root.unmount();
  });
});

async function openWeek(container: HTMLElement) {
  await click(byText(container, "nav button", "Dia"));
  await click(viewSwitch(container));
}

test("Semana names each bar in text, so its meaning is not carried by colour alone", async () => {
  const day = (hour: number, minute = 0) => new Date(2026, 8, 27, hour, minute, 0);
  const entries: DaybookEntry[] = [
    sleepEntry("s", day(20), day(22)),
    {
      id: "b",
      kind: "breast",
      startedAt: day(9, 26).toISOString(),
      endedAt: day(9, 40).toISOString(),
      runs: [{ side: "left", startedAt: day(9, 26).toISOString(), endedAt: day(9, 40).toISOString() }],
      note: "",
    },
    { id: "m", kind: "medicine", at: day(11).toISOString(), name: "Vitamina D", amount: 4, unit: "drops", note: "" },
    { id: "d", kind: "diaper", at: day(13).toISOString(), condition: "wet", note: "" },
    { id: "h", kind: "health", at: day(15).toISOString(), title: "Tosse", note: "" },
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openWeek(container);
  const strip = container.querySelector('[data-day="2026-09-27"]');
  assert.ok(strip);
  const labels = [...strip.querySelectorAll('[role="img"]')].map((node) =>
    node.getAttribute("aria-label"),
  );
  assert.deepEqual(labels.sort(), [
    "Amamentação, 09:26 – 09:40",
    "Fralda, 13:00",
    "Remédio, 11:00",
    "Saúde, 15:00",
    "Sono, 20:00 – 22:00",
  ]);
  await act(async () => {
    root.unmount();
  });
});

test("Dia opens on now today and on the first entry of another day", async () => {
  const entries = [
    sleepEntry("s27", new Date(2026, 8, 27, 20, 0, 0), new Date(2026, 8, 27, 21, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  // This DOM has no layout, so give the scroller one: 600px visible of 2000px.
  const proto = dom.window.HTMLElement.prototype;
  Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => 600 });
  Object.defineProperty(proto, "scrollHeight", { configurable: true, get: () => 2000 });
  await click(byText(container, "nav button", "Dia"));
  const track = container.querySelector<HTMLElement>(".sky-tl");
  assert.ok(track);
  // 15:00 at 44px an hour plus the canvas margin, two thirds of the way down.
  assert.equal(track.scrollTop, 15 * 44 + 14 - (2 / 3) * 600);
  const week = container.querySelector('[role="group"][aria-label="Dia"]');
  assert.ok(week);
  await click([...week.querySelectorAll<HTMLElement>("button")][5]);
  // 20:00 less one hour of lead-in.
  assert.equal(container.querySelector<HTMLElement>(".sky-tl")?.scrollTop, 836);
  delete (proto as { clientHeight?: number }).clientHeight;
  delete (proto as { scrollHeight?: number }).scrollHeight;
  await act(async () => {
    root.unmount();
  });
});

test("Conta lists the baby, then the language, then the sky, with the sample loader last", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-06-01" },
  });
  await click(byText(container, "nav button", "Conta"));
  const account = container.querySelector('[data-testid="sky-account"]');
  assert.ok(account);
  assert.equal(account.querySelector("h1")?.textContent, "Conta");
  const order = [...account.children].map(
    (child) =>
      child.querySelector("h2, legend")?.textContent ?? child.tagName.toLowerCase(),
  );
  assert.deepEqual(order, ["h1", "Bebé", "Idioma", "Céu"]);
  const baby = account.querySelector<HTMLElement>(".sky-acc-baby");
  assert.ok(baby);
  assert.match(baby.textContent ?? "", /Isaac/);
  assert.match(baby.textContent ?? "", /meses/);
  await click(baby);
  assert.ok(document.querySelector("#daybook-baby-birth"));
  await act(async () => {
    root.unmount();
  });
});

test("the classic Conta at / has no heading, baby group or sky picker", () => {
  const html = renderToStaticMarkup(
    <DaybookTestProvider
      value={{
        now: nowMs,
        ready: true,
        recovered: false,
        saveError: false,
        showLegacyHint: false,
        store: emptyState(),
        commit: () => false,
        dismissLegacyHint: () => undefined,
      }}
    >
      <AccountScreen />
    </DaybookTestProvider>,
  );
  assert.doesNotMatch(html, /<h1|<h2|sky-account|sky-theme"/);
  assert.match(html, /Português/);
});

test("the Dia view button is on Dia only, in both views, and is a 44px target", async () => {
  const { container, root } = await renderSky(emptyState());
  assert.ok(container.querySelector('[data-testid="sky-view-switch"]') === null);

  await click(byText(container, "nav button", "Dia"));
  for (let round = 0; round < 2; round += 1) {
    const button = viewSwitch(container);
    assert.equal(container.querySelectorAll('[data-testid="sky-view-switch"]').length, 1);
    assert.ok(button.closest("nav") === null);
    assert.equal(getComputedStyle(button).width, "44px");
    assert.equal(getComputedStyle(button).height, "44px");
    await click(button);
  }

  await click(byText(container, "nav button", "Conta"));
  assert.ok(container.querySelector('[data-testid="sky-view-switch"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("the Dia header is one row: the day on the left, the view button and the baby on the right", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-06-01" },
  });
  await click(byText(container, "nav button", "Dia"));
  const head = container.querySelector(".sky-b-head");
  assert.ok(head);
  assert.deepEqual(
    [...head.children].map((child) => child.tagName),
    ["H1", "DIV"],
  );
  assert.equal(getComputedStyle(head).display, "flex");
  const tools = [...(head.lastElementChild?.children ?? [])];
  assert.deepEqual(
    tools.map((node) => node.getAttribute("aria-label")),
    ["Semana", "Isaac"],
  );
  // Nothing sits between the top of the screen and the day's title.
  assert.equal(container.querySelector(".sky-journal")?.firstElementChild, head);
  await act(async () => {
    root.unmount();
  });
});
