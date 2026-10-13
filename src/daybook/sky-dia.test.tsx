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
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { startSleep } from "@/daybook/log.ts";
import { SkyShell } from "@/daybook/sky-shell";
import { emptyState } from "@/daybook/storage.ts";
import { DaybookTestProvider, type DaybookApi } from "@/daybook/store.tsx";
import type { DaybookEntry, DaybookState } from "@/daybook/types.ts";

const style = document.createElement("style");
style.textContent =
  readFileSync(path.join(process.cwd(), "src/daybook/daybook.css"), "utf8") +
  readFileSync(path.join(process.cwd(), "src/daybook/sky.css"), "utf8");
document.head.appendChild(style);

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();

function sleepEntry(
  id: string,
  start: Date,
  end: Date | null,
): DaybookEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    note: "",
  };
}

async function renderSky(initial: DaybookState): Promise<{
  container: HTMLDivElement;
  root: Root;
  getStore: () => DaybookState;
}> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  let getStore: () => DaybookState = () => initial;
  await act(async () => {
    root.render(
      <ReactiveSky
        initial={initial}
        onStore={(read) => {
          getStore = read;
        }}
      />,
    );
  });
  const dia = [...container.querySelectorAll("nav button")].find(
    (button) => button.textContent?.trim() === "Dia",
  );
  assert.ok(dia);
  await act(async () => {
    (dia as HTMLElement).click();
  });
  return { container, root, getStore };
}

function ReactiveSky({
  initial,
  onStore,
}: {
  initial: DaybookState;
  onStore?: (read: () => DaybookState) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    onStore?.(() => storeRef.current);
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

function mainEl(container: ParentNode): HTMLElement {
  const main = container.querySelector("main[data-app=sky]");
  assert.ok(main);
  return main as HTMLElement;
}

test("awake gaps distinguish between-sleeps duration from awake-for to-now copy", async () => {
  const entries = [
    sleepEntry("sleep-morning", new Date(2026, 8, 28, 10, 0, 0), new Date(2026, 8, 28, 11, 0, 0)),
    sleepEntry("sleep-afternoon", new Date(2026, 8, 28, 13, 0, 0), new Date(2026, 8, 28, 14, 0, 0)),
  ];
  const state = { ...emptyState(), entries };
  const { container, root } = await renderSky(state);
  const gaps = [...container.querySelectorAll("[data-gap-tonow]")];
  const between = gaps.find((node) => node.getAttribute("data-gap-tonow") === "false");
  const toNow = gaps.find((node) => node.getAttribute("data-gap-tonow") === "true");
  assert.ok(between);
  assert.ok(toNow);
  assert.doesNotMatch(between.textContent ?? "", /acordado há/);
  assert.match(toNow.textContent ?? "", /acordado há/);
  await act(async () => {
    root.unmount();
  });
});

test("clicking a sleep block opens the sleep logger and hides nav", async () => {
  const entries = [
    sleepEntry("sleep-click", new Date(2026, 8, 28, 10, 0, 0), new Date(2026, 8, 28, 11, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  const block = container.querySelector('[data-entry-id="sleep-click"]');
  assert.ok(block);
  await act(async () => {
    (block as HTMLElement).click();
  });
  assert.match(container.textContent ?? "", /A dormir/);
  assert.equal(
    [...container.querySelectorAll("button")].some(
      (button) => button.textContent?.trim() === "Linha de tempo",
    ),
    false,
  );
  await act(async () => {
    root.unmount();
  });
});

test("week strip switches the visible sleep block by day", async () => {
  const entries = [
    sleepEntry("sleep-27", new Date(2026, 8, 27, 20, 0, 0), new Date(2026, 8, 27, 21, 0, 0)),
    sleepEntry("sleep-28", new Date(2026, 8, 28, 10, 0, 0), new Date(2026, 8, 28, 11, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  assert.ok(container.querySelector('[data-entry-id="sleep-28"]'));
  assert.equal(container.querySelector('[data-entry-id="sleep-27"]'), null);
  const weekGroup = container.querySelector('[role="group"][aria-label="Dia"]');
  assert.ok(weekGroup);
  const weekButtons = [...weekGroup.querySelectorAll("button")];
  assert.equal(weekButtons.length, 7);
  await act(async () => {
    (weekButtons[5] as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-entry-id="sleep-27"]'));
  assert.equal(container.querySelector('[data-entry-id="sleep-28"]'), null);
  await act(async () => {
    root.unmount();
  });
});

test("stopping open sleep returns sky-day without adding entries", async () => {
  const start = new Date(2026, 8, 28, 14, 0, 0);
  const initial = startSleep(emptyState(), start);
  const { container, root, getStore } = await renderSky(initial);
  const main = mainEl(container);
  assert.match(main.className, /sky-night/);
  const openBlock = container.querySelector('[data-entry-id]');
  assert.ok(openBlock);
  const entryId = openBlock.getAttribute("data-entry-id");
  assert.ok(entryId);
  await act(async () => {
    (openBlock as HTMLElement).click();
  });
  const stop = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Parar",
  );
  assert.ok(stop);
  await act(async () => {
    (stop as HTMLElement).click();
  });
  assert.doesNotMatch(mainEl(container).className, /sky-night/);
  assert.match(mainEl(container).className, /sky-day/);
  const sleepEntries = getStore().entries.filter((e) => e.kind === "sleep");
  assert.equal(sleepEntries.length, 1);
  assert.ok(sleepEntries[0].endedAt);
  await act(async () => {
    root.unmount();
  });
});

test("Início Ver o dia todo returns to today Dia heading", async () => {
  const { container, root } = await renderSky(emptyState());
  const inicio = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Início",
  );
  assert.ok(inicio);
  await act(async () => {
    (inicio as HTMLElement).click();
  });
  const seeAll = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Ver o dia todo",
  );
  assert.ok(seeAll);
  await act(async () => {
    (seeAll as HTMLElement).click();
  });
  const heading = container.querySelector("h1");
  assert.ok(heading);
  assert.match(heading.textContent ?? "", /Hoje/);
  await act(async () => {
    root.unmount();
  });
});

test("the + sheet lists every kind with short labels and full accessible names, plus Novo", async () => {
  const { container, root } = await renderSky(emptyState());
  const fab = container.querySelector("button.sky-fab") as HTMLElement | null;
  assert.ok(fab);
  await act(async () => {
    fab.click();
  });
  assert.ok(container.querySelector(".sky-journal.is-open-sheet"));
  const items = [...container.querySelectorAll('.sky-sheet [role="menuitem"]')];
  assert.deepEqual(
    items.map((item) => item.textContent?.trim()),
    ["Sono", "Mamada", "Fralda", "Remédio", "Saúde", "Novo"],
  );
  assert.deepEqual(
    items.slice(0, 5).map((item) => item.getAttribute("aria-label")),
    ["A dormir", "Amamentação", "Fralda", "Medicamentos", "Saúde"],
  );
  await act(async () => {
    root.unmount();
  });
});
