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

function viewSwitch(container: ParentNode): HTMLElement {
  const group = container.querySelector<HTMLElement>(".sky-seg");
  assert.ok(group);
  return group;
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

test("Dia switches between the journal, the week list and statistics, and Dia stays current", async () => {
  const entries = [
    sleepEntry("s1", new Date(2026, 8, 27, 20, 0, 0), new Date(2026, 8, 27, 21, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await click(byText(container, "nav button", "Dia"));
  const labels = [...viewSwitch(container).querySelectorAll("button")].map((button) =>
    button.textContent?.trim(),
  );
  assert.deepEqual(labels, ["Diário", "Semana", "Estatísticas"]);
  assert.ok(container.querySelector('[data-testid="sky-track"]'));

  await click(byText(viewSwitch(container), "button", "Semana"));
  assert.ok(container.querySelector('[data-testid="sky-timeline"]'));
  assert.equal(container.querySelector('[data-testid="sky-track"]'), null);
  assert.ok(container.querySelector('[data-day="2026-09-27"]'));
  assert.equal(
    container.querySelector('nav button[aria-current="page"]')?.textContent?.trim(),
    "Dia",
  );

  await click(byText(viewSwitch(container), "button", "Estatísticas"));
  assert.ok(container.querySelector('[data-testid="sky-week-chart"]'));
  assert.equal(
    byText(viewSwitch(container), "button", "Estatísticas").getAttribute("aria-pressed"),
    "true",
  );

  // Leaving Dia and coming back keeps the view.
  await click(byText(container, "nav button", "Hoje"));
  await click(byText(container, "nav button", "Dia"));
  assert.ok(container.querySelector('[data-testid="sky-week-chart"]'));

  await click(byText(viewSwitch(container), "button", "Diário"));
  assert.ok(container.querySelector('[data-testid="sky-track"]'));
  await act(async () => {
    root.unmount();
  });
});

test("the week list shows its date in the app's language, not the browser's", async () => {
  const { container, root } = await renderSky(emptyState());
  await click(byText(container, "nav button", "Dia"));
  await click(byText(viewSwitch(container), "button", "Semana"));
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

test("statistics names the chart and what the average is", async () => {
  const entries = [
    sleepEntry("s1", new Date(2026, 8, 27, 20, 0, 0), new Date(2026, 8, 27, 22, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await click(byText(container, "nav button", "Dia"));
  await click(byText(viewSwitch(container), "button", "Estatísticas"));
  assert.equal(container.querySelector("h2")?.textContent, "Últimos 7 dias");
  assert.match(container.textContent ?? "", /2h\s+média de sono por dia/);
  assert.equal(container.querySelectorAll(".sky-stats-legend li").length, 3);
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

test("the Dia view switch sits above the tab bar, only on Dia, in every view", async () => {
  const { container, root } = await renderSky(emptyState());
  assert.equal(container.querySelector(".sky-seg"), null);

  await click(byText(container, "nav button", "Dia"));
  for (const view of ["Diário", "Semana", "Estatísticas"]) {
    await click(byText(viewSwitch(container), "button", view));
    const seg = viewSwitch(container);
    const nav = container.querySelector("nav.sky-nav");
    assert.ok(nav);
    // One switch, as the last thing before the tab bar, and not inside the screen it changes.
    assert.equal(container.querySelectorAll(".sky-seg").length, 1);
    assert.equal(seg.nextElementSibling, nav);
    assert.equal(seg.closest("nav"), null);
    assert.equal(getComputedStyle(seg).position, "absolute");
    assert.equal(getComputedStyle(seg).bottom, "80px");
    // The buttons stay one thumb-sized target tall.
    assert.equal(getComputedStyle(seg.querySelector("button") as Element).minHeight, "44px");
  }

  await click(byText(container, "nav button", "Conta"));
  assert.equal(container.querySelector(".sky-seg"), null);
  await act(async () => {
    root.unmount();
  });
});

test("the Dia header is one row: the day and the baby, with no switch above it", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-06-01" },
  });
  await click(byText(container, "nav button", "Dia"));
  const head = container.querySelector(".sky-b-head");
  assert.ok(head);
  assert.deepEqual(
    [...head.children].map((child) => child.tagName),
    ["H1", "BUTTON"],
  );
  assert.equal(getComputedStyle(head).display, "flex");
  assert.equal(head.querySelector("button")?.getAttribute("aria-label"), "Isaac");
  // Nothing sits between the top of the screen and the day's title.
  assert.equal(container.querySelector(".sky-journal")?.firstElementChild, head);
  await act(async () => {
    root.unmount();
  });
});
