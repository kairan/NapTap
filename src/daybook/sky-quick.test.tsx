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
import { afterEach, test, vi } from "vitest";
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { t } from "@/daybook/i18n.ts";
import { openBreast } from "@/daybook/log.ts";
import { SkyShell } from "@/daybook/sky-shell";
import { emptyState } from "@/daybook/storage.ts";
import { DaybookTestProvider, type DaybookApi } from "@/daybook/store.tsx";
import type { DaybookEntry, DaybookState, MedicineEntry } from "@/daybook/types.ts";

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

async function renderSky(
  initial: DaybookState,
  apiPatch?: Partial<DaybookApi>,
): Promise<{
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
        apiPatch={apiPatch}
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
  apiPatch,
  onStore,
}: {
  initial: DaybookState;
  apiPatch?: Partial<DaybookApi>;
  onStore?: (read: () => DaybookState) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  const saveError = apiPatch?.saveError ?? false;
  useEffect(() => {
    onStore?.(() => storeRef.current);
  }, [onStore]);
  const api: DaybookApi = {
    now: nowMs,
    ready: true,
    recovered: false,
    saveError,
    showLegacyHint: false,
    store,
    commit(recipe) {
      if (apiPatch?.commit) return apiPatch.commit(recipe);
      const next = recipe(storeRef.current);
      if (next === storeRef.current) return false;
      storeRef.current = next;
      setStore(next);
      return true;
    },
    dismissLegacyHint: () => undefined,
    ...apiPatch,
  };
  return (
    <DaybookTestProvider value={api}>
      <SkyShell />
    </DaybookTestProvider>
  );
}

async function openInicio(container: ParentNode): Promise<void> {
  const inicio = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Hoje",
  );
  assert.ok(inicio);
  await act(async () => {
    (inicio as HTMLElement).click();
  });
}

async function openDiaperPanel(container: ParentNode): Promise<void> {
  const orb = container.querySelector('[data-testid="sky-orb-diaper"]');
  assert.ok(orb);
  await act(async () => {
    (orb as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="sky-diaper-panel"]'));
}

function diaperCount(state: DaybookState): number {
  return state.entries.filter((entry) => entry.kind === "diaper").length;
}

afterEach(() => {
  vi.useRealTimers();
});

test("wet diaper quick log shows undo and undo removes entry", async () => {
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  await openDiaperPanel(container);
  const wet = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Molhada",
  );
  assert.ok(wet);
  await act(async () => {
    (wet as HTMLElement).click();
  });
  assert.equal(diaperCount(getStore()), 1);
  assert.equal(getStore().entries.find((e) => e.kind === "diaper")?.condition, "wet");
  const undoBar = container.querySelector('[data-testid="sky-undo"]');
  assert.ok(undoBar);
  assert.match(undoBar.textContent ?? "", /Desfazer/);
  const undoBtn = [...undoBar.querySelectorAll("button")].find((b) =>
    (b.textContent ?? "").includes("Desfazer"),
  );
  assert.ok(undoBtn);
  await act(async () => {
    (undoBtn as HTMLElement).click();
  });
  assert.equal(diaperCount(getStore()), 0);
  await act(async () => {
    root.unmount();
  });
});

test("undo status stays until dismissed by another quick log or tab change", async () => {
  vi.useFakeTimers();
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  await openDiaperPanel(container);
  const wet = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Molhada",
  );
  assert.ok(wet);
  await act(async () => {
    (wet as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="sky-undo"]'));
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  assert.ok(container.querySelector('[data-testid="sky-undo"]'));
  const diaTab = [...container.querySelectorAll("nav button")].find(
    (button) => button.textContent?.trim() === "Dia",
  );
  assert.ok(diaTab);
  await act(async () => {
    (diaTab as HTMLElement).click();
  });
  assert.equal(container.querySelector('[data-testid="sky-undo"]'), null);
  await act(async () => {
    root.unmount();
  });
});

test("breast E then D keeps one session with left ended and right open", async () => {
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  const leftBtn = [...container.querySelectorAll("button")].find((button) =>
    (button.textContent ?? "").includes("Mamada Esquerdo"),
  );
  assert.ok(leftBtn);
  assert.match(leftBtn.textContent ?? "", /próximo/);
  await act(async () => {
    (leftBtn as HTMLElement).click();
  });
  let open = openBreast(getStore());
  assert.ok(open);
  const leftRun = open.runs.find((run) => !run.endedAt);
  assert.ok(leftRun);
  assert.equal(leftRun.side, "left");
  const switchRight = [...container.querySelectorAll("button")].find((button) =>
    (button.textContent ?? "").includes("D ▶"),
  );
  assert.ok(switchRight);
  await act(async () => {
    (switchRight as HTMLElement).click();
  });
  assert.equal(getStore().entries.filter((e) => e.kind === "breast").length, 1);
  open = openBreast(getStore());
  assert.ok(open);
  const endedLeft = open.runs.find((run) => run.side === "left");
  const openRight = open.runs.find((run) => !run.endedAt);
  assert.ok(endedLeft?.endedAt);
  assert.ok(openRight);
  assert.equal(openRight.side, "right");
  await act(async () => {
    root.unmount();
  });
});

test("completed left-only session marks D as próximo not E", async () => {
  const entries: DaybookEntry[] = [
    {
      id: "breast-done",
      kind: "breast",
      startedAt: new Date(2026, 8, 28, 10, 0, 0).toISOString(),
      endedAt: new Date(2026, 8, 28, 10, 15, 0).toISOString(),
      runs: [
        {
          side: "left",
          startedAt: new Date(2026, 8, 28, 10, 0, 0).toISOString(),
          endedAt: new Date(2026, 8, 28, 10, 15, 0).toISOString(),
        },
      ],
      note: "",
    },
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openInicio(container);
  const leftBtn = [...container.querySelectorAll("button")].find((button) =>
    (button.textContent ?? "").includes("Mamada Esquerdo"),
  );
  const rightBtn = [...container.querySelectorAll("button")].find((button) =>
    (button.textContent ?? "").includes("Mamada Direito"),
  );
  assert.equal(leftBtn, undefined);
  assert.ok(rightBtn);
  assert.match(rightBtn.textContent ?? "", /próximo/);
  await act(async () => {
    root.unmount();
  });
});

test("medicine orb with prior opens confirm panel and does not write", async () => {
  const prior: MedicineEntry = {
    id: "med-1",
    kind: "medicine",
    name: "Vitamina D",
    amount: 2,
    unit: "drops",
    at: new Date(2026, 8, 28, 8, 0, 0).toISOString(),
    note: "",
  };
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    entries: [prior],
  });
  await openInicio(container);
  const orb = container.querySelector('[data-testid="sky-orb-medicine"]');
  assert.ok(orb);
  assert.equal(orb.getAttribute("aria-label"), t("pt", "orb.medicine"));
  assert.equal(orb.getAttribute("aria-expanded"), "false");
  await act(async () => {
    (orb as HTMLElement).click();
  });
  assert.equal(getStore().entries.filter((e) => e.kind === "medicine").length, 1);
  assert.equal(orb.getAttribute("aria-expanded"), "true");
  assert.ok(container.querySelector('[data-testid="sky-medicine-panel"]'));
  assert.match(container.textContent ?? "", /Vitamina D · 2 gotas/);
  assert.match(container.textContent ?? "", /há 4h/);
  await act(async () => {
    root.unmount();
  });
});

test("medicine Registar logs repeat dose; undo removes only the new one", async () => {
  const prior: MedicineEntry = {
    id: "med-1",
    kind: "medicine",
    name: "Vit",
    amount: 5,
    unit: "drops",
    at: new Date(2026, 8, 28, 8, 0, 0).toISOString(),
    note: "",
  };
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    entries: [prior],
  });
  await openInicio(container);
  const orb = container.querySelector('[data-testid="sky-orb-medicine"]');
  assert.ok(orb);
  await act(async () => {
    (orb as HTMLElement).click();
  });
  const confirm = container.querySelector('[data-testid="sky-medicine-confirm"]');
  assert.ok(confirm);
  assert.match(confirm.textContent ?? "", /Registar de novo/);
  assert.match(confirm.textContent ?? "", /5 gotas/);
  await act(async () => {
    (confirm as HTMLElement).click();
  });
  const meds = getStore().entries.filter((e) => e.kind === "medicine");
  assert.equal(meds.length, 2);
  const newest = meds.find((e) => e.id !== prior.id);
  assert.ok(newest);
  assert.equal(newest.name, "Vit");
  assert.equal(newest.amount, 5);
  assert.equal(newest.unit, "drops");
  assert.equal(container.querySelector('[data-testid="sky-medicine-panel"]'), null);
  assert.match(
    container.querySelector('[data-testid="sky-undo"]')?.textContent ?? "",
    /Vit 5 gotas/,
  );
  const undoBtn = container.querySelector('[data-testid="sky-undo"] button');
  assert.ok(undoBtn);
  await act(async () => {
    (undoBtn as HTMLElement).click();
  });
  assert.equal(getStore().entries.filter((e) => e.kind === "medicine").length, 1);
  assert.ok(getStore().entries.some((e) => e.id === prior.id));
  await act(async () => {
    root.unmount();
  });
});

test("medicine Registar ignores a second press in the same turn", async () => {
  const prior: MedicineEntry = {
    id: "med-1",
    kind: "medicine",
    name: "Vit",
    amount: 5,
    unit: "drops",
    at: new Date(2026, 8, 28, 8, 0, 0).toISOString(),
    note: "",
  };
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    entries: [prior],
  });
  await openInicio(container);
  const orb = container.querySelector('[data-testid="sky-orb-medicine"]');
  assert.ok(orb);
  await act(async () => {
    (orb as HTMLElement).click();
  });
  const confirm = container.querySelector('[data-testid="sky-medicine-confirm"]') as HTMLElement;
  assert.ok(confirm);
  await act(async () => {
    confirm.click();
    confirm.click();
  });
  assert.equal(getStore().entries.filter((e) => e.kind === "medicine").length, 2);
  await act(async () => {
    root.unmount();
  });
});

test("medicine quick log without prior opens logger and adds no entry", async () => {
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  const med = container.querySelector('[data-testid="sky-orb-medicine"]');
  assert.ok(med);
  await act(async () => {
    (med as HTMLElement).click();
  });
  assert.equal(getStore().entries.length, 0);
  assert.ok(container.querySelector('[data-field="medicine-name"]'));
  assert.equal(
    container.querySelector('nav'),
    null,
  );
  await act(async () => {
    root.unmount();
  });
});

test("failed commit shows save failed and does not add diaper", async () => {
  const { container, root, getStore } = await renderSky(emptyState(), {
    saveError: true,
    commit() {
      return false;
    },
  });
  await openInicio(container);
  await openDiaperPanel(container);
  const wet = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Molhada",
  );
  assert.ok(wet);
  await act(async () => {
    (wet as HTMLElement).click();
  });
  assert.equal(diaperCount(getStore()), 0);
  assert.match(container.textContent ?? "", new RegExp(t("pt", "notice.saveFailed")));
  assert.equal(container.querySelector('[role="alert"]')?.textContent?.trim(), t("pt", "notice.saveFailed"));
  await act(async () => {
    root.unmount();
  });
});

test("statistics week chart shows sleep span, average, and today column", async () => {
  const entries = [
    sleepEntry(
      "sleep-span",
      new Date(2026, 8, 27, 23, 0, 0),
      new Date(2026, 8, 28, 2, 0, 0),
    ),
  ];
  const nowStats = new Date(2026, 8, 28, 15, 0, 0).getTime();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  let storeState: DaybookState = { ...emptyState(), entries };
  await act(async () => {
    root.render(
      <DaybookTestProvider
        value={{
          now: nowStats,
          ready: true,
          recovered: false,
          saveError: false,
          showLegacyHint: false,
          get store() {
            return storeState;
          },
          commit(recipe) {
            const next = recipe(storeState);
            if (next === storeState) return false;
            storeState = next;
            return true;
          },
          dismissLegacyHint: () => undefined,
        }}
      >
        <SkyShell />
      </DaybookTestProvider>,
    );
  });
  // Statistics live inside Dia, behind its view switch.
  const diaTab = [...container.querySelectorAll("nav button")].find(
    (button) => button.textContent?.trim() === "Dia",
  );
  assert.ok(diaTab);
  await act(async () => {
    (diaTab as HTMLElement).click();
  });
  const statsTab = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Estatísticas",
  );
  assert.ok(statsTab);
  await act(async () => {
    (statsTab as HTMLElement).click();
  });
  const col27 = container.querySelector('[data-day="2026-09-27"]');
  const col28 = container.querySelector('[data-day="2026-09-28"]');
  const col22 = container.querySelector('[data-day="2026-09-22"]');
  assert.ok(col27?.hasAttribute("data-sleep"));
  assert.ok(col28?.hasAttribute("data-sleep"));
  assert.ok(col22);
  assert.equal(col22.hasAttribute("data-sleep"), false);
  assert.match(container.textContent ?? "", /média/);
  assert.match(container.textContent ?? "", /1h 30min/);
  const todayCol = container.querySelector('[data-today="true"]');
  assert.ok(todayCol);
  assert.equal(todayCol.getAttribute("data-day"), "2026-09-28");
  await act(async () => {
    root.unmount();
  });
});

test("Desfazer stays up when the undo write fails", async () => {
  let writes = 0;
  const { container, root } = await renderSky(emptyState(), {
    commit(recipe) {
      writes += 1;
      if (writes > 1) return false;
      recipe(emptyState());
      return true;
    },
  });
  await openInicio(container);
  await openDiaperPanel(container);
  const wet = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Molhada",
  );
  assert.ok(wet);
  await act(async () => {
    (wet as HTMLElement).click();
  });
  const undoBtn = container.querySelector('[data-testid="sky-undo"] button');
  assert.ok(undoBtn);
  await act(async () => {
    (undoBtn as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="sky-undo"]'));
  await act(async () => {
    root.unmount();
  });
});

test("opening an entry drops the pending Desfazer so it cannot overwrite the edit", async () => {
  vi.useFakeTimers();
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  await openDiaperPanel(container);
  const wet = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Molhada",
  );
  assert.ok(wet);
  await act(async () => {
    (wet as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="sky-undo"]'));
  const row = container.querySelector(".sky-li");
  assert.ok(row);
  await act(async () => {
    (row as HTMLElement).click();
  });
  // Back on Início after the form closes, there is nothing left to undo.
  assert.equal(container.querySelector('[data-testid="sky-undo"]'), null);
  await act(async () => {
    root.unmount();
  });
});
