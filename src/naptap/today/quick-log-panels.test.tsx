import { Window } from "happy-dom";
import { readStylesheets } from "@/naptap/stylesheets.ts";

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

import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { t } from "@/naptap/i18n.ts";
import { openBreast } from "@/naptap/domain/log/breast.ts";
import { AppShell } from "@/naptap/shell";
import { emptyState } from "@/naptap/storage/storage.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { LogEntry, LogState, HealthEntry, MedicineEntry } from "@/naptap/domain/types.ts";

const style = document.createElement("style");
style.textContent =
  readStylesheets();
document.head.appendChild(style);

const nowMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

async function renderSky(
  initial: LogState,
  apiPatch?: Partial<LogApi>,
): Promise<{
  container: HTMLDivElement;
  root: Root;
  getStore: () => LogState;
}> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  let getStore: () => LogState = () => initial;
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
  initial: LogState;
  apiPatch?: Partial<LogApi>;
  onStore?: (read: () => LogState) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  const saveError = apiPatch?.saveError ?? false;
  useEffect(() => {
    onStore?.(() => storeRef.current);
  }, [onStore]);
  const api: LogApi = {
    now: nowMs,
    readNow: () => (vi.isFakeTimers() ? Date.now() : nowMs),
    ready: true,
    recovered: false,
    saveError,
    store,
    commit(recipe) {
      if (apiPatch?.commit) return apiPatch.commit(recipe);
      const save = (next: LogState) => {
        storeRef.current = next;
        setStore(next);
        return true;
      };
      return commitState(storeRef.current, recipe, save, new Date(vi.isFakeTimers() ? Date.now() : nowMs)).outcome;
    },
    ...apiPatch,
  };
  return (
    <LogTestProvider value={api}>
      <AppShell />
    </LogTestProvider>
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
  assert.ok(container.querySelector('[data-testid="naptap-diaper-panel"]'));
}

function diaperCount(state: LogState): number {
  return state.entries.filter((entry) => entry.kind === "diaper").length;
}

afterEach(() => {
  vi.useRealTimers();
});

test("wet diaper quick log adds one wet entry and shows no toast or undo", async () => {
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
  assert.doesNotMatch(container.textContent ?? "", /Desfazer|Registado/);
  const burst = container.querySelector(
    '[data-testid="sky-orb-diaper"] [data-testid="log-confirm"][data-show]',
  );
  assert.ok(burst);
  assert.equal(burst.getAttribute("aria-hidden"), "true");
  await act(async () => {
    root.unmount();
  });
});

test("breast E then D keeps one session with left ended and right open", async () => {
  // A switch inside the tap window is a double tap bouncing back, so the second tap comes later.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(nowMs);
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  await act(async () => {
    (container.querySelector('[data-testid="sky-orb-breast"]') as HTMLElement).click();
  });
  const leftBtn = container.querySelector('[data-testid="sky-breast-panel"] [data-next]');
  assert.ok(leftBtn);
  assert.match(leftBtn.textContent ?? "", /Esquerdo/);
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
    (button.textContent ?? "").includes("Retomar D"),
  );
  assert.ok(switchRight);
  vi.setSystemTime(nowMs + 5000);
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
  const entries: LogEntry[] = [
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
  await act(async () => {
    (container.querySelector('[data-testid="sky-orb-breast"]') as HTMLElement).click();
  });
  const next = container.querySelectorAll('[data-testid="sky-breast-panel"] [data-next]');
  assert.equal(next.length, 1);
  assert.match(next[0]?.textContent ?? "", /Direito/);
  assert.match(next[0]?.textContent ?? "", /próximo/);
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

test("medicine Registar logs the repeat dose without a toast", async () => {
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
  const confirm = container.querySelector('[data-testid="naptap-medicine-confirm"]');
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
  assert.ok(container.querySelector('[data-testid="sky-medicine-panel"]') === null);
  assert.doesNotMatch(container.textContent ?? "", /Desfazer|Registado/);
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
  const confirm = container.querySelector('[data-testid="naptap-medicine-confirm"]') as HTMLElement;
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
  assert.ok(container.querySelector('nav') === null);
  await act(async () => {
    root.unmount();
  });
});

test("failed commit shows save failed and does not add diaper", async () => {
  const { container, root, getStore } = await renderSky(emptyState(), {
    saveError: true,
    commit() {
      return { ok: false, how: "storage" } as const;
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


const priorHealth: HealthEntry = {
  id: "h-1",
  kind: "health",
  title: "Febre",
  at: new Date(2026, 8, 28, 8, 0, 0).toISOString(),
  note: "",
};

test("health orb with prior opens a confirm panel, and Registar logs the same title", async () => {
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    entries: [priorHealth],
  });
  await openInicio(container);
  const orb = container.querySelector('[data-testid="sky-orb-health"]') as HTMLElement;
  assert.ok(orb);
  await act(async () => {
    orb.click();
  });
  assert.equal(getStore().entries.length, 1);
  assert.equal(orb.getAttribute("aria-expanded"), "true");
  const panel = container.querySelector('[data-testid="sky-health-panel"]');
  assert.ok(panel);
  assert.match(panel.textContent ?? "", /Febre/);
  assert.match(panel.textContent ?? "", /há 4h/);
  const confirm = container.querySelector('[data-testid="sky-health-confirm"]') as HTMLElement;
  assert.match(confirm.textContent ?? "", /Registar de novo · Febre/);
  await act(async () => {
    confirm.click();
    confirm.click();
  });
  const health = getStore().entries.filter((e) => e.kind === "health");
  assert.equal(health.length, 2);
  assert.equal((health.find((e) => e.id !== "h-1") as HealthEntry).title, "Febre");
  assert.ok(container.querySelector('[data-testid="sky-health-panel"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("health panel's Outro evento opens the empty health form", async () => {
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    entries: [priorHealth],
  });
  await openInicio(container);
  await act(async () => {
    (container.querySelector('[data-testid="sky-orb-health"]') as HTMLElement).click();
  });
  const other = [...container.querySelectorAll('[data-testid="sky-health-panel"] button')].find(
    (b) => b.textContent === "Outro evento",
  ) as HTMLElement;
  assert.ok(other);
  await act(async () => {
    other.click();
  });
  assert.equal(getStore().entries.length, 1);
  assert.equal((container.querySelector('[data-field="health-title"]') as HTMLInputElement).value, "");
  await act(async () => {
    root.unmount();
  });
});

test("health quick log without prior opens the form and adds no entry", async () => {
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  await act(async () => {
    (container.querySelector('[data-testid="sky-orb-health"]') as HTMLElement).click();
  });
  assert.equal(getStore().entries.length, 0);
  assert.ok(container.querySelector('[data-field="health-title"]'));
  await act(async () => {
    root.unmount();
  });
});

test("Mamada's panel says how long ago the last feed ended; Sono's leaves it to the state card while awake", async () => {
  const sleep: LogEntry = {
    id: "s-1",
    kind: "sleep",
    startedAt: new Date(2026, 8, 28, 9, 0, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 10, 30, 0).toISOString(),
    note: "",
  };
  const feed: LogEntry = {
    id: "b-1",
    kind: "breast",
    startedAt: new Date(2026, 8, 28, 11, 0, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 11, 20, 0).toISOString(),
    runs: [
      {
        side: "right",
        startedAt: new Date(2026, 8, 28, 11, 0, 0).toISOString(),
        endedAt: new Date(2026, 8, 28, 11, 20, 0).toISOString(),
      },
    ],
    note: "",
  };
  const { container, root } = await renderSky({ ...emptyState(), entries: [sleep, feed] });
  await openInicio(container);
  await act(async () => {
    (container.querySelector('[data-testid="sky-orb-sleep"]') as HTMLElement).click();
  });
  const sleepPanel = container.querySelector('[data-testid="sky-sleep-panel"]');
  // The state card reads "Acordado há 1h 30min" right above: the panel does not repeat it.
  assert.doesNotMatch(sleepPanel?.textContent ?? "", /Último sono/);
  await act(async () => {
    (container.querySelector('[data-testid="sky-orb-breast"]') as HTMLElement).click();
  });
  const breastPanel = container.querySelector('[data-testid="sky-breast-panel"]');
  assert.match(breastPanel?.textContent ?? "", /Última amamentação · D\s*há 40min/);
  await act(async () => {
    root.unmount();
  });
});

test("Sono and Mamada panels have no last-time line before the first one", async () => {
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  await act(async () => {
    (container.querySelector('[data-testid="sky-orb-sleep"]') as HTMLElement).click();
  });
  assert.doesNotMatch(container.textContent ?? "", /Último sono/);
  await act(async () => {
    (container.querySelector('[data-testid="sky-orb-breast"]') as HTMLElement).click();
  });
  assert.doesNotMatch(container.textContent ?? "", /Última amamentação/);
  await act(async () => {
    root.unmount();
  });
});

const bottleType = { id: "bottle", name: "Biberão", icon: "bottle" as const, timed: false };
const bathType = { id: "bath", name: "Banho", icon: "bath" as const, timed: true };

test("an instant custom type with an earlier entry opens a repeat panel, and Registar logs it", async () => {
  const prior: LogEntry = {
    id: "c-1",
    kind: "custom",
    mode: "instant",
    typeId: "bottle",
    at: new Date(2026, 8, 28, 8, 0, 0).toISOString(),
    note: "",
  };
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    eventTypes: [bottleType],
    entries: [prior],
  });
  await openInicio(container);
  const orb = [...container.querySelectorAll(".naptap-quick .naptap-circle")].find(
    (o) => o.querySelector(".naptap-circle-label")?.textContent === "Biberão",
  ) as HTMLElement;
  await act(async () => {
    orb.click();
  });
  assert.equal(orb.getAttribute("aria-expanded"), "true");
  const panel = container.querySelector('[data-testid="sky-custom-panel"]');
  assert.match(panel?.textContent ?? "", /Biberão\s*há 4h/);
  const confirm = container.querySelector('[data-testid="sky-custom-confirm"]') as HTMLElement;
  assert.match(confirm.textContent ?? "", /Registar de novo · Biberão/);
  await act(async () => {
    confirm.click();
    confirm.click();
  });
  assert.equal(getStore().entries.filter((e) => e.kind === "custom").length, 2);
  assert.ok(container.querySelector('[data-testid="sky-custom-panel"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("an instant custom type with no entry yet opens its form, and a timed one shows when it last ended", async () => {
  const ended: LogEntry = {
    id: "t-1",
    kind: "custom",
    mode: "timer",
    typeId: "bath",
    startedAt: new Date(2026, 8, 28, 9, 0, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 9, 30, 0).toISOString(),
    note: "",
  };
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    eventTypes: [bottleType, bathType],
    entries: [ended],
  });
  await openInicio(container);
  const orbFor = (name: string) =>
    [...container.querySelectorAll(".naptap-quick .naptap-circle")].find(
      (o) => o.querySelector(".naptap-circle-label")?.textContent === name,
    ) as HTMLElement;
  await act(async () => {
    orbFor("Banho").click();
  });
  assert.match(
    container.querySelector('[data-testid="sky-custom-panel"]')?.textContent ?? "",
    /Banho\s*há 2h 30min/,
  );
  await act(async () => {
    orbFor("Biberão").click();
  });
  assert.equal(getStore().entries.length, 1);
  // The form replaces Início, so the tab bar is gone; no panel opened.
  assert.ok(container.querySelector("nav") === null);
  await act(async () => {
    root.unmount();
  });
});

test("an untimed type whose only entries are kept timers opens its panel, with when the last one ended", async () => {
  const ended: LogEntry = {
    id: "t-1",
    kind: "custom",
    mode: "timer",
    typeId: "bottle",
    startedAt: new Date(2026, 8, 28, 9, 0, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 9, 30, 0).toISOString(),
    note: "",
  };
  const { container, root } = await renderSky({
    ...emptyState(),
    eventTypes: [bottleType],
    entries: [ended],
  });
  await openInicio(container);
  const orb = [...container.querySelectorAll(".naptap-quick .naptap-circle")].find(
    (o) => o.querySelector(".naptap-circle-label")?.textContent === "Biberão",
  ) as HTMLElement;
  await act(async () => {
    orb.click();
  });
  const panel = container.querySelector('[data-testid="sky-custom-panel"]');
  assert.ok(panel);
  assert.match(panel.textContent ?? "", /Biberão\s*há 2h 30min/);
  assert.ok(container.querySelector('[data-testid="sky-custom-confirm"]'));
  await act(async () => {
    root.unmount();
  });
});

test("Escape on the + sheet closes the sheet and leaves the panel under it open", async () => {
  const { container, root } = await renderSky(emptyState());
  await openDiaperPanel(container);
  const panel = () => container.querySelector(".naptap-diaper-panel");
  assert.ok(panel());
  await act(async () => {
    (container.querySelector("button.naptap-fab") as HTMLElement).click();
  });
  const escape = () =>
    act(async () => {
      window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
    });
  await escape();
  assert.ok(container.querySelector(".naptap-sheet") === null);
  assert.ok(panel());
  await escape();
  assert.ok(panel() === null);
  await act(async () => {
    root.unmount();
  });
});

// The kinds' tile colours were Dia's alone, and the tiles had no fill on Hoje.
test("every tile of the + sheet has its fill on Hoje", async () => {
  const { container, root } = await renderSky(emptyState());
  await act(async () => {
    (container.querySelector("button.naptap-fab") as HTMLElement).click();
  });
  const tiles = [...container.querySelectorAll(".naptap-add-card")];
  assert.equal(tiles.length, 6);
  for (const tile of tiles) {
    assert.notEqual(getComputedStyle(tile).getPropertyValue("--bg").trim(), "", tile.className);
  }
  await act(async () => {
    root.unmount();
  });
});

test("the + sheet on Hoje seals the page, and closing it gives the page and the focus back", async () => {
  const { container, root } = await renderSky(emptyState());
  const fab = container.querySelector("button.naptap-fab") as HTMLElement;
  for (const close of ["Escape", "scrim"]) {
    await act(async () => {
      fab.click();
    });
    assert.ok(container.querySelector(".naptap-scroll")?.hasAttribute("inert"), close);
    assert.ok(container.querySelector("nav.naptap-nav")?.hasAttribute("inert"), close);
    await act(async () => {
      if (close === "scrim") (container.querySelector(".naptap-sheet-bg") as HTMLElement).click();
      else window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
    });
    assert.equal(container.querySelectorAll("[inert]").length, 0, close);
    assert.equal(document.activeElement, fab, close);
  }
  await act(async () => {
    root.unmount();
  });
});
