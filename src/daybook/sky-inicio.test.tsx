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
import { t } from "@/daybook/i18n.ts";
import { SkyShell } from "@/daybook/sky-shell";
import { emptyState } from "@/daybook/storage.ts";
import { DaybookTestProvider, type DaybookApi } from "@/daybook/store.tsx";
import type { DaybookEntry, DaybookState } from "@/daybook/types.ts";

const style = document.createElement("style");
style.textContent =
  readFileSync(path.join(process.cwd(), "src/daybook/daybook.css"), "utf8") +
  readFileSync(path.join(process.cwd(), "src/daybook/sky.css"), "utf8");
document.head.appendChild(style);

const nowMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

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

async function openInicio(container: ParentNode): Promise<void> {
  const inicio = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Início",
  );
  assert.ok(inicio);
  await act(async () => {
    (inicio as HTMLElement).click();
  });
}

function mainEl(container: ParentNode): HTMLElement {
  const main = container.querySelector("main[data-app=sky]");
  assert.ok(main);
  return main as HTMLElement;
}

test("awake after completed sleep shows live state, typical hint, and Dormir starts sleep with undo", async () => {
  const entries = [
    sleepEntry("sleep-morning", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 10, 0, 0)),
  ];
  const state: DaybookState = {
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries,
  };
  const { container, root, getStore } = await renderSky(state);
  await openInicio(container);
  const status = container.querySelector('[role="status"]');
  assert.ok(status);
  assert.match(status.getAttribute("aria-label") ?? "", /Acordado/);
  assert.match(status.textContent ?? "", /\d/);
  const hint = container.querySelector('[data-testid="sky-hint"]');
  assert.ok(hint);
  const hintText = hint.textContent ?? "";
  assert.match(hintText, /típico/);
  assert.match(hintText, /1h 45min/);
  assert.match(hintText, /2h 15min/);
  assert.doesNotMatch(hintText, /\d{1,2}:\d{2}/);
  const countBefore = getStore().entries.length;
  const dormir = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Dormir",
  );
  assert.ok(dormir);
  await act(async () => {
    (dormir as HTMLElement).click();
  });
  assert.equal(getStore().entries.length, countBefore + 1);
  assert.ok(container.querySelector('[data-testid="sky-undo"]'));
  const sleepForm = container.querySelector('[data-action="open-form-sleep"]');
  assert.ok(sleepForm);
  await act(async () => {
    (sleepForm as HTMLElement).click();
  });
  assert.match(container.textContent ?? "", /A dormir/);
  assert.equal(getStore().entries.length, countBefore + 1);
  await act(async () => {
    root.unmount();
  });
});

test("open sleep yields sleeping status, no typical hint, and night sky", async () => {
  const entries = [
    sleepEntry("sleep-open", new Date(2026, 8, 28, 11, 0, 0), null),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openInicio(container);
  const status = container.querySelector('[role="status"]');
  assert.ok(status);
  assert.match(status.textContent ?? "", /A dormir/);
  assert.equal(container.querySelector('[data-testid="sky-hint"]'), null);
  assert.match(mainEl(container).className, /sky-night/);
  await act(async () => {
    root.unmount();
  });
});

test("breast quick action shows próximo and next side letter", async () => {
  const entries: DaybookEntry[] = [
    sleepEntry("sleep-done", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 10, 0, 0)),
    {
      id: "breast-done",
      kind: "breast",
      startedAt: new Date(2026, 8, 28, 10, 30, 0).toISOString(),
      endedAt: new Date(2026, 8, 28, 10, 45, 0).toISOString(),
      runs: [
        {
          side: "left",
          startedAt: new Date(2026, 8, 28, 10, 30, 0).toISOString(),
          endedAt: new Date(2026, 8, 28, 10, 45, 0).toISOString(),
        },
      ],
      note: "",
    },
  ];
  const { container, root } = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries,
  });
  await openInicio(container);
  const nextRight = [...container.querySelectorAll("button")].find(
    (button) =>
      (button.textContent ?? "").includes("D") &&
      (button.textContent ?? "").includes("próximo"),
  );
  assert.ok(nextRight);
  await act(async () => {
    root.unmount();
  });
});

test("missing birth date shows set-birth control that opens baby dialog", async () => {
  const entries = [
    sleepEntry("sleep-morning", new Date(2026, 8, 28, 10, 0, 0), new Date(2026, 8, 28, 11, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openInicio(container);
  const label = t("pt", "age.setBirthDate");
  const setBirth = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === label,
  );
  assert.ok(setBirth);
  await act(async () => {
    (setBirth as HTMLElement).click();
  });
  assert.ok(document.querySelector("#daybook-baby-birth"));
  await act(async () => {
    root.unmount();
  });
});

test("Ver o dia todo still opens Dia on today", async () => {
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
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
