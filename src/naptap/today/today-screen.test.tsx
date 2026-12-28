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
import { AppShell } from "@/naptap/shell";
import { emptyState } from "@/naptap/storage/storage.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { LogEntry, LogState } from "@/naptap/domain/types.ts";

const style = document.createElement("style");
style.textContent =
  readStylesheets();
document.head.appendChild(style);

const nowMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

// Only Date is faked: a timer button ignores a tap that undoes the one before it inside a short
// window, so a test moves the clock past that window (or stays inside it) on purpose.
function fakeClock(): (ms: number) => void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(nowMs);
  return (ms) => vi.setSystemTime(Date.now() + ms);
}

afterEach(() => {
  vi.useRealTimers();
});

function sleepEntry(
  id: string,
  start: Date,
  end: Date | null,
): LogEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    note: "",
  };
}

async function renderSky(initial: LogState, at: number = nowMs): Promise<{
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
        at={at}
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
  at,
  onStore,
}: {
  initial: LogState;
  at: number;
  onStore?: (read: () => LogState) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    onStore?.(() => storeRef.current);
  }, [onStore]);
  const api: LogApi = {
    now: at,
    // The shown clock stands still in a test. With a fake clock the real one moves with it, as
    // in the app, where the shown clock is only the last second's tick.
    readNow: () => (vi.isFakeTimers() ? Date.now() : at),
    ready: true,
    recovered: false,
    saveError: false,
    store,
    commit(recipe) {
      const save = (next: LogState) => {
        storeRef.current = next;
        setStore(next);
        return true;
      };
      return commitState(storeRef.current, recipe, save, new Date(vi.isFakeTimers() ? Date.now() : at)).outcome;
    },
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

async function click(target: Element | null) {
  assert.ok(target);
  await act(async () => {
    (target as HTMLElement).click();
  });
}

function byNavText(container: ParentNode, text: string): Element | null {
  return (
    [...container.querySelectorAll("nav button")].find(
      (button) => button.textContent?.trim() === text,
    ) ?? null
  );
}

function byText(container: ParentNode, text: string): Element | null {
  return (
    [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === text,
    ) ?? null
  );
}

function mainEl(container: ParentNode): HTMLElement {
  const main = container.querySelector("main[data-app=sky]");
  assert.ok(main);
  return main as HTMLElement;
}

test("awake after completed sleep shows live state, typical hint, and Sono starts sleep with no toast, from its tile", async () => {
  const entries = [
    sleepEntry("sleep-morning", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 10, 0, 0)),
  ];
  const state: LogState = {
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries,
  };
  const { container, root, getStore } = await renderSky(state);
  await openInicio(container);
  const status = container.querySelector('[role="status"]');
  assert.ok(status);
  assert.match(status.textContent ?? "", /acordado há/);
  assert.ok(status.getAttribute("aria-label") === null);
  // The minutes sit beside the live region, not in it, so they change without a word.
  assert.doesNotMatch(status.textContent ?? "", /\d/);
  assert.match(container.querySelector(".naptap-center")?.textContent ?? "", /\d/);
  // The typical time awake lives on the day bar, not in a card of its own.
  assert.ok(container.querySelector('[data-testid="sky-hint"]') === null);
  assert.ok(container.querySelector(".sky-nowcard") === null);
  const countBefore = getStore().entries.length;
  // Sono is a tile that opens its panel, and the panel starts the sleep.
  await click(container.querySelector('[data-testid="sky-orb-sleep"]'));
  await click(byText(container, "Dormir agora"));
  assert.equal(getStore().entries.length, countBefore + 1);
  assert.doesNotMatch(container.textContent ?? "", /Desfazer|Registado/);
  assert.match(status.textContent ?? "", /A dormir/);
  await act(async () => {
    root.unmount();
  });
});

test("open sleep yields sleeping status and no typical hint, and the sky stays on the clock", async () => {
  const entries = [
    sleepEntry("sleep-open", new Date(2026, 8, 28, 11, 0, 0), null),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openInicio(container);
  const status = container.querySelector('[role="status"]');
  assert.ok(status);
  assert.match(status.textContent ?? "", /A dormir/);
  assert.ok(container.querySelector('[data-testid="sky-hint"]') === null);
  assert.doesNotMatch(mainEl(container).className, /sky-night/);
  assert.match(mainEl(container).className, /sky-day/);
  await act(async () => {
    root.unmount();
  });
});

test("the Mamada panel marks the next side as próximo", async () => {
  const entries: LogEntry[] = [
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
  await click(container.querySelector('[data-testid="sky-orb-breast"]'));
  const nextRight = container.querySelector('[data-testid="sky-breast-panel"] [data-next]');
  assert.ok(nextRight);
  assert.match(nextRight.textContent ?? "", /Direito/);
  assert.match(nextRight.textContent ?? "", /próximo/);
  await act(async () => {
    root.unmount();
  });
});

test("a brand-new log has no empty meta line under the number", async () => {
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  assert.ok(container.querySelector(".naptap-center-meta") === null);
  await act(async () => {
    root.unmount();
  });
});

test("missing birth date turns the age line into a set-birth control that opens baby dialog", async () => {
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
  assert.equal(setBirth.className, "naptap-top-link");
  await act(async () => {
    (setBirth as HTMLElement).click();
  });
  assert.ok(document.querySelector("#naptap-baby-birth"));
  await act(async () => {
    root.unmount();
  });
  assert.ok(document.querySelector("#naptap-baby-birth") === null);

  // An open sleep makes the wake-window hint yield, and the age line is still the control.
  const sleeping = await renderSky({
    ...emptyState(),
    entries: [sleepEntry("sleep-open", new Date(2026, 8, 28, 11, 0, 0), null)],
  });
  await openInicio(sleeping.container);
  const duringSleep = [...sleeping.container.querySelectorAll("header button")].find(
    (button) => button.textContent?.trim() === label,
  );
  assert.ok(duringSleep);
  assert.equal(duringSleep.className, "naptap-top-link");
  assert.ok(sleeping.container.querySelector(".naptap-top small") === null);
  await act(async () => {
    (duringSleep as HTMLElement).click();
  });
  assert.ok(document.querySelector("#naptap-baby-birth"));
  await act(async () => {
    sleeping.root.unmount();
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

test("a repeat label shows a name that holds replacement patterns", async () => {
  const at = new Date(2026, 8, 28, 8, 0, 0).toISOString();
  const medicine: LogEntry = {
    id: "med-1",
    kind: "medicine",
    name: "Vitamina $'",
    amount: 2,
    unit: "ml",
    at,
    note: "",
  };
  const health: LogEntry = {
    id: "h-1",
    kind: "health",
    title: "Febre$&",
    at,
    note: "",
  };
  const custom: LogEntry = {
    id: "c-1",
    kind: "custom",
    mode: "instant",
    typeId: "banho",
    at,
    note: "",
  };
  const { container, root } = await renderSky({
    ...emptyState(),
    entries: [medicine, health, custom],
    eventTypes: [{ id: "banho", name: "Banho$'", icon: "star", timed: false }],
  });
  await openInicio(container);
  await click(container.querySelector('[data-testid="sky-orb-medicine"]'));
  assert.equal(
    container.querySelector('[data-testid="naptap-medicine-confirm"]')?.textContent,
    "Registar de novo · Vitamina $', 2 ml",
  );
  await click(container.querySelector('[data-testid="sky-orb-health"]'));
  assert.equal(
    container.querySelector('[data-testid="sky-health-confirm"]')?.textContent,
    "Registar de novo · Febre$&",
  );
  const customOrb = [...container.querySelectorAll("button")].find(
    (button) => button.querySelector(".naptap-tile-label")?.textContent === "Banho$'",
  );
  await click(customOrb ?? null);
  assert.equal(
    container.querySelector('[data-testid="sky-custom-confirm"]')?.textContent,
    "Registar de novo · Banho$'",
  );
  await act(async () => {
    root.unmount();
  });
});

test("medicine and diaper confirm panels close each other", async () => {
  const prior: LogEntry = {
    id: "med-1",
    kind: "medicine",
    name: "Vit",
    amount: 1,
    unit: "drops",
    at: new Date(2026, 8, 28, 8, 0, 0).toISOString(),
    note: "",
  };
  const { container, root } = await renderSky({ ...emptyState(), entries: [prior] });
  await openInicio(container);
  const diaper = container.querySelector('[data-testid="sky-orb-diaper"]');
  const medicine = container.querySelector('[data-testid="sky-orb-medicine"]');
  assert.ok(diaper);
  assert.ok(medicine);
  await act(async () => {
    (diaper as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="naptap-diaper-panel"]'));
  await act(async () => {
    (medicine as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="naptap-diaper-panel"]') === null);
  assert.ok(container.querySelector('[data-testid="sky-medicine-panel"]'));
  await act(async () => {
    (diaper as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="sky-medicine-panel"]') === null);
  assert.ok(container.querySelector('[data-testid="naptap-diaper-panel"]'));
  await act(async () => {
    root.unmount();
  });
});

test("Fralda orb toggles diaper panel; Molhada logs and closes panel", async () => {
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  const orb = container.querySelector('[data-testid="sky-orb-diaper"]');
  assert.ok(orb);
  assert.equal(orb.getAttribute("aria-expanded"), "false");
  await act(async () => {
    (orb as HTMLElement).click();
  });
  assert.equal(orb.getAttribute("aria-expanded"), "true");
  assert.ok(container.querySelector('[data-testid="naptap-diaper-panel"]'));
  const wet = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Molhada",
  );
  assert.ok(wet);
  await act(async () => {
    (wet as HTMLElement).click();
  });
  assert.equal(getStore().entries.filter((e) => e.kind === "diaper").length, 1);
  assert.ok(container.querySelector('[data-testid="naptap-diaper-panel"]') === null);
  assert.equal(orb.getAttribute("aria-expanded"), "false");
  await act(async () => {
    root.unmount();
  });
});

test("orb names match the visible labels, and form orbs open a dialog", async () => {
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  assert.deepEqual(
    [...container.querySelectorAll(".naptap-quick .naptap-tile-label")].map((label) =>
      label.textContent?.trim(),
    ),
    ["Sono", "Amamentação", "Fralda", "Remédio", "Saúde", "Novo tipo"],
  );
  const diaperOrb = container.querySelector('[data-testid="sky-orb-diaper"]');
  assert.ok(diaperOrb);
  assert.match(diaperOrb.textContent ?? "", /Fralda/);
  assert.equal(diaperOrb.getAttribute("aria-label"), t("pt", "diaper.title"));
  assert.ok(diaperOrb.getAttribute("aria-haspopup") === null);
  assert.doesNotMatch(diaperOrb.className, /sky-q-form/);
  await act(async () => {
    root.unmount();
  });
});

test("/sky opens on Início", async () => {
  const { container, root } = await renderSky(emptyState());
  const current = container.querySelector('nav button[aria-current="page"]');
  assert.ok(current);
  assert.equal(current.textContent?.trim(), "Hoje");
  assert.ok(container.querySelector(".naptap-day-bar"));
  await act(async () => {
    root.unmount();
  });
});

test("Conta on /sky picks a sky theme that pins the background and is saved", async () => {
  const { container, root, getStore } = await renderSky(emptyState());
  const conta = [...container.querySelectorAll("nav button")].find(
    (button) => button.textContent?.trim() === "Conta",
  );
  assert.ok(conta);
  await act(async () => {
    (conta as HTMLElement).click();
  });
  assert.equal(container.querySelector("h1")?.textContent, "Conta");
  const language = container.querySelector('[aria-labelledby="sky-acc-language"]');
  assert.ok(language);
  const portuguese = [...language.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Português",
  );
  assert.ok(portuguese);
  assert.equal(portuguese.getAttribute("aria-pressed"), "true");
  assert.match(portuguese.className, /sky-theme-opt/);
  const picker = container.querySelector('[data-testid="sky-theme"]');
  assert.ok(picker);
  const options = [...picker.querySelectorAll("button")];
  assert.deepEqual(
    options.map((button) => button.textContent?.trim()),
    ["Pela hora do dia", "Amanhecer", "Pleno dia", "Entardecer", "Noite"],
  );
  assert.equal(options[0].getAttribute("aria-pressed"), "true");
  await act(async () => {
    options[4].click();
  });
  assert.equal(getStore().skyTheme, "night");
  assert.match(mainEl(container).className, /sky-night/);
  assert.equal(options[4].getAttribute("aria-pressed"), "true");
  await act(async () => {
    root.unmount();
  });
});

test("the sky hint describes the chosen sky: it changes with the hour only on auto", async () => {
  const { container, root } = await renderSky(emptyState());
  await click(byNavText(container, "Conta"));
  const picker = container.querySelector('[data-testid="sky-theme"]');
  assert.ok(picker);
  const hint = () => picker.querySelector(".naptap-muted")?.textContent;
  assert.equal(hint(), t("pt", "sky.theme.autoHint"));
  await click([...picker.querySelectorAll("button")][4]);
  assert.equal(hint(), t("pt", "sky.theme.pinnedHint"));
  assert.notEqual(t("pt", "sky.theme.pinnedHint"), t("pt", "sky.theme.autoHint"));
  assert.notEqual(t("en", "sky.theme.pinnedHint"), t("en", "sky.theme.autoHint"));
  await click([...picker.querySelectorAll("button")][0]);
  assert.equal(hint(), t("pt", "sky.theme.autoHint"));
  await act(async () => {
    root.unmount();
  });
});

test("a running sleep shows whole minutes in the hero and counts seconds in the recent list", async () => {
  const cases: [Date, string, string][] = [
    [new Date(2026, 8, 28, 11, 47, 53), "12min", "12min 7 s"],
    [new Date(2026, 8, 28, 10, 48, 0), "1h 12min", "1h 12min"],
    [new Date(2026, 8, 28, 11, 59, 30), "<1min", "30 s"],
  ];
  for (const [start, expected, row] of cases) {
    const { container, root } = await renderSky({
      ...emptyState(),
      entries: [sleepEntry("sleep-open", start, null)],
    });
    await openInicio(container);
    assert.equal(container.querySelector(".naptap-live-num")?.textContent, expected);
    assert.equal(container.querySelector(".naptap-item-value")?.textContent, row);
    assert.doesNotMatch(container.querySelector(".naptap-center")?.textContent ?? "", /\d\s?sec?\b/);
    await act(async () => {
      root.unmount();
    });
  }
});

test("the recent list shows every row of today, newest first", async () => {
  // Eight naps between 00:30 and 11:00 today, 90 minutes apart.
  const midnight = new Date(2026, 8, 28, 0, 0, 0).getTime();
  const naps = Array.from({ length: 8 }, (_, index) => {
    const start = midnight + (30 + index * 90) * 60_000;
    return sleepEntry(`nap-${index}`, new Date(start), new Date(start + 30 * 60_000));
  });
  const { container, root } = await renderSky({ ...emptyState(), entries: naps });
  await openInicio(container);
  const clocks = [...container.querySelectorAll(".naptap-item small")].map((node) =>
    node.textContent?.trim(),
  );
  // Each nap is timed, so each row reads start – end and its length.
  assert.deepEqual(clocks, [
    "11:00 – 11:30 · 30min",
    "09:30 – 10:00 · 30min",
    "08:00 – 08:30 · 30min",
    "06:30 – 07:00 · 30min",
    "05:00 – 05:30 · 30min",
    "03:30 – 04:00 · 30min",
    "02:00 – 02:30 · 30min",
    "00:30 – 01:00 · 30min",
  ]);
  await act(async () => {
    root.unmount();
  });
});

test("a timed row shows when it ended or that it is running, and an instant shows its time", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    entries: [
      sleepEntry("done", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 9, 15, 0)),
      sleepEntry("running", new Date(2026, 8, 28, 11, 0, 0), null),
      {
        id: "diaper-1",
        kind: "diaper",
        at: new Date(2026, 8, 28, 10, 0, 0).toISOString(),
        condition: "wet",
        note: "",
      },
    ],
  });
  await openInicio(container);
  const clocks = [...container.querySelectorAll(".naptap-item small")].map((node) =>
    node.textContent?.trim(),
  );
  assert.deepEqual(clocks, ["11:00 – Em curso", "10:00", "08:00 – 09:15 · 1h 15min"]);
  await act(async () => {
    root.unmount();
  });
});

test("a timer that began yesterday evening keeps its real start in the list", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    eventTypes: [{ id: "bath", name: "Banho", icon: "bath", timed: true }],
    entries: [
      {
        id: "custom-night",
        kind: "custom",
        mode: "timer",
        typeId: "bath",
        startedAt: new Date(2026, 8, 27, 23, 30, 0).toISOString(),
        endedAt: new Date(2026, 8, 28, 0, 40, 0).toISOString(),
        note: "",
      },
    ],
  });
  await openInicio(container);
  const clocks = [...container.querySelectorAll(".naptap-item small")].map((node) =>
    node.textContent?.trim(),
  );
  assert.deepEqual(clocks, ["23:30 – 00:40 · 1h 10min"]);
  await act(async () => {
    root.unmount();
  });
});

test("a sleep started this very second is in the recent list at once", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    entries: [sleepEntry("sleep-new", new Date(nowMs), null)],
  });
  await openInicio(container);
  assert.equal(container.querySelectorAll(".naptap-item-value").length, 1);
  assert.equal(container.querySelector(".naptap-item-value")?.textContent, "0 s");
  await act(async () => {
    root.unmount();
  });
});

test("a sleep started after the shown second is in the recent list at once, not at the next minute", async () => {
  const wait = fakeClock();
  // The tap was stamped with the real clock, which has moved on since the last one-second tick.
  wait(800);
  const { container, root } = await renderSky({
    ...emptyState(),
    entries: [sleepEntry("sleep-new", new Date(nowMs + 400), null)],
  });
  await openInicio(container);
  assert.equal(container.querySelectorAll(".naptap-item-value").length, 1);
  // The hero follows the same clock, not the last tick.
  assert.match(container.querySelector('[role="status"]')?.textContent ?? "", /A dormir/);
  await act(async () => {
    root.unmount();
  });
});

test("a running sleep row has a stop button that wakes the baby, and a finished row has none", async () => {
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    entries: [
      sleepEntry("done", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 9, 0, 0)),
      sleepEntry("open", new Date(2026, 8, 28, 11, 0, 0), null),
    ],
  });
  await openInicio(container);
  const stops = container.querySelectorAll(".naptap-item-stop");
  assert.equal(stops.length, 1);
  assert.equal(stops[0]?.getAttribute("aria-label"), "Acordou");
  assert.ok(stops[0]?.closest(".naptap-item")?.textContent?.includes("11:00"));
  // The stop sits beside the row's open button, never inside it.
  assert.ok(!stops[0]?.closest(".naptap-item-open"));
  await click(stops[0] ?? null);
  const stored = getStore().entries.find((entry) => entry.id === "open");
  assert.ok(stored?.kind === "sleep" && stored.endedAt !== null);
  assert.equal(container.querySelectorAll(".naptap-item-stop").length, 0);
  assert.doesNotMatch(container.textContent ?? "", /Desfazer|Registado/);
  await act(async () => {
    root.unmount();
  });
});

test("a running mamada row counts the side's seconds and its stop ends the feed", async () => {
  const start = new Date(2026, 8, 28, 11, 59, 20);
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    entries: [
      {
        id: "feed",
        kind: "breast",
        startedAt: start.toISOString(),
        endedAt: null,
        runs: [{ side: "left", startedAt: start.toISOString(), endedAt: null }],
        note: "",
      },
    ],
  });
  await openInicio(container);
  assert.equal(container.querySelector(".naptap-item-value")?.textContent, "40 s");
  const stop = container.querySelector(".naptap-item-stop");
  assert.equal(stop?.getAttribute("aria-label"), "Terminar");
  await click(stop);
  const stored = getStore().entries[0];
  assert.ok(stored?.kind === "breast" && stored.endedAt !== null);
  assert.equal(container.querySelectorAll(".naptap-item-stop").length, 0);
  await act(async () => {
    root.unmount();
  });
});

test("the live region carries the state only, so a running timer does not announce itself", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    entries: [sleepEntry("sleep-open", new Date(2026, 8, 28, 11, 47, 53), null)],
  });
  await openInicio(container);
  const regions = container.querySelectorAll('[role="status"]');
  assert.equal(regions.length, 1);
  assert.equal(regions[0].textContent, "A dormir");
  assert.ok(container.querySelector(".naptap-center [aria-live]") === null);
  assert.ok(container.querySelector(".naptap-live-num"));
  assert.equal(regions[0].contains(container.querySelector(".naptap-live-num")), false);
  await act(async () => {
    root.unmount();
  });
});

test("the orb row turns a vertical wheel into sideways scroll and marks hidden edges", async () => {
  const { container, root } = await renderSky(emptyState());
  const row = container.querySelector(".naptap-quick") as HTMLElement | null;
  assert.ok(row);
  Object.defineProperty(row, "scrollWidth", { configurable: true, value: 600 });
  Object.defineProperty(row, "clientWidth", { configurable: true, value: 358 });
  row.dispatchEvent(new Event("scroll"));
  assert.ok(row.hasAttribute("data-more-end"));
  assert.ok(!row.hasAttribute("data-more-start"));

  const down = new WheelEvent("wheel", { deltaY: 100, cancelable: true });
  row.dispatchEvent(down);
  assert.equal(down.defaultPrevented, true);
  assert.equal(row.scrollLeft, 100);
  row.dispatchEvent(new Event("scroll"));
  assert.ok(row.hasAttribute("data-more-start"));

  row.scrollLeft = 242;
  const pastEnd = new WheelEvent("wheel", { deltaY: 100, cancelable: true });
  row.dispatchEvent(pastEnd);
  assert.equal(pastEnd.defaultPrevented, false, "at the end the page scrolls instead");
  await act(async () => {
    root.unmount();
  });
});

test("a tile that widens in place marks the edge it now hides", async () => {
  const observers: { items: Element[]; resized: () => void }[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      items: Element[] = [];
      constructor(readonly resized: () => void) {
        observers.push(this);
      }
      observe(item: Element) {
        this.items.push(item);
      }
      disconnect() {}
    },
  );
  const { container, root } = await renderSky(emptyState());
  const row = container.querySelector(".naptap-quick") as HTMLElement | null;
  const tile = container.querySelector('[data-testid="sky-orb-breast"]');
  assert.ok(row && tile);
  assert.ok(!row.hasAttribute("data-more-end"));
  Object.defineProperty(row, "scrollWidth", { configurable: true, value: 400 });
  Object.defineProperty(row, "clientWidth", { configurable: true, value: 390 });
  for (const observer of observers) if (observer.items.includes(tile)) observer.resized();
  assert.ok(row.hasAttribute("data-more-end"));
  await act(async () => {
    root.unmount();
  });
  vi.unstubAllGlobals();
});

test("the day bar shows the wake window when awake, and not while asleep", async () => {
  const awake = {
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries: [sleepEntry("s1", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 10, 0, 0))],
  };
  const a = await renderSky(awake);
  assert.ok(a.container.querySelector('[data-testid="sky-wake-band"]'));
  assert.ok(a.container.querySelector('[data-testid="sky-gauge"]') === null);
  await act(async () => {
    a.root.unmount();
  });

  const asleep = {
    ...awake,
    entries: [...awake.entries, { ...sleepEntry("s2", new Date(2026, 8, 28, 11, 0, 0), null) }],
  };
  const s = await renderSky(asleep);
  assert.ok(s.container.querySelector('[data-testid="sky-wake-band"]') === null);
  await act(async () => {
    s.root.unmount();
  });
});

test("the day bar draws today's sleeps from 0h to 24h, the running one marked, and the sun at now", async () => {
  // Now is 12:00, half way along the bar.
  const { container, root } = await renderSky({
    ...emptyState(),
    entries: [
      sleepEntry("night", new Date(2026, 8, 27, 21, 0, 0), new Date(2026, 8, 28, 6, 0, 0)),
      sleepEntry("nap", new Date(2026, 8, 28, 10, 48, 0), null),
    ],
  });
  const bar = container.querySelector(".naptap-day-bar");
  const sleeps = [...container.querySelectorAll<HTMLElement>(".naptap-day-bar-sleep")].map((block) => ({
    right: block.style.right,
    width: block.style.width,
    running: block.hasAttribute("data-running"),
  }));
  assert.deepEqual(sleeps, [
    { right: "75%", width: "25%", running: false },
    { right: "50%", width: "5%", running: true },
  ]);
  assert.equal(container.querySelector<HTMLElement>(".sky-sun")?.style.left, "50%");
  // With no wake window to describe, the bar has no words, so a screen reader skips it.
  assert.equal(bar?.getAttribute("aria-hidden"), "true");
  assert.ok(bar?.getAttribute("role") === null);
  await act(async () => {
    root.unmount();
  });
});

test("the day bar draws a timed event on the line and an instant as a dot, in the activity's colour", async () => {
  const iso = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0).toISOString();
  const { container, root } = await renderSky({
    ...emptyState(),
    eventTypes: [{ id: "walk", name: "Passeio", icon: "walk", color: "sky", timed: true }],
    entries: [
      { id: "feed", kind: "breast", startedAt: iso(6), endedAt: iso(7, 12), runs: [{ side: "left", startedAt: iso(6), endedAt: iso(7, 12) }], note: "" },
      { id: "diaper", kind: "diaper", at: iso(3, 36), condition: "wet", note: "" },
      { id: "walk-1", kind: "custom", mode: "timer", typeId: "walk", startedAt: iso(10, 48), endedAt: null, note: "" },
    ],
  });
  const marks = (selector: string) =>
    [...container.querySelectorAll<HTMLElement>(selector)].map((mark) => ({
      kind: mark.dataset.kind,
      left: mark.style.left,
      right: mark.style.right,
      width: mark.style.width,
      sky: mark.classList.contains("naptap-color-sky"),
      running: mark.hasAttribute("data-running"),
    }));
  assert.deepEqual(marks(".naptap-day-bar-dot"), [{ kind: "diaper", left: "15%", right: "", width: "", sky: false, running: false }]);
  assert.deepEqual(
    marks(".naptap-day-bar-timed").sort((a, b) => b.right.localeCompare(a.right)),
    [
      { kind: "breast", left: "", right: "70%", width: "5%", sky: false, running: false },
      { kind: "custom", left: "", right: "50%", width: "5%", sky: true, running: true },
    ],
  );
  await act(async () => {
    root.unmount();
  });
});

test("the line under the minutes joins its two parts, and drops the dot with only one", async () => {
  const nap = sleepEntry("nap", new Date(2026, 8, 28, 9, 0, 0), new Date(2026, 8, 28, 10, 30, 0));
  const alone = await renderSky({ ...emptyState(), entries: [nap] });
  assert.equal(alone.container.querySelector(".naptap-center-meta")?.textContent, "desde as 10:30");
  await act(async () => {
    alone.root.unmount();
  });
  const feed: LogEntry = {
    id: "feed",
    kind: "breast",
    startedAt: new Date(2026, 8, 28, 11, 0, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 11, 10, 0).toISOString(),
    runs: [
      { side: "left", startedAt: new Date(2026, 8, 28, 11, 0, 0).toISOString(), endedAt: new Date(2026, 8, 28, 11, 10, 0).toISOString() },
    ],
    note: "",
  };
  const both = await renderSky({ ...emptyState(), entries: [nap, feed] });
  assert.match(
    both.container.querySelector(".naptap-center-meta")?.textContent ?? "",
    /^desde as 10:30 · última amamentação há \S+$/,
  );
  await act(async () => {
    both.root.unmount();
  });
});

test("a night that began yesterday keeps its real start and shows its whole length", async () => {
  const entries = [
    sleepEntry(
      "night",
      new Date(2026, 8, 27, 22, 0, 0),
      new Date(2026, 8, 28, 7, 0, 0),
    ),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openInicio(container);
  const row = container.querySelector(".naptap-item");
  assert.ok(row);
  assert.match(row.textContent ?? "", /22:00/);
  assert.doesNotMatch(row.textContent ?? "", /00:00/);
  // 22:00 to 07:00 is nine hours, not the seven that fall today.
  assert.match(row.querySelector(".naptap-item-length")?.textContent ?? "", /^9h$/);
  await act(async () => {
    root.unmount();
  });
});

test("an overnight row leaves its pause out and counts seconds while it runs", async () => {
  // Asleep since 22:00 yesterday, paused for an hour; the clock is 12:00: 14 hours less 1.
  const open: LogEntry = {
    ...(sleepEntry("night", new Date(2026, 8, 27, 22, 0, 0), null) as Extract<
      LogEntry,
      { kind: "sleep" }
    >),
    pausedMs: 3_600_000,
  };
  const { container, root } = await renderSky({ ...emptyState(), entries: [open] });
  await openInicio(container);
  const value = container.querySelector(".naptap-item-value")?.textContent ?? "";
  assert.equal(value, "13h");
  await act(async () => {
    root.unmount();
  });
  // A night that began 90 seconds before midnight counts them too: 12h 1min, not today's 12h.
  const shortNight = sleepEntry("short", new Date(2026, 8, 27, 23, 58, 30), null);
  const again = await renderSky({ ...emptyState(), entries: [shortNight] });
  await openInicio(again.container);
  assert.match(
    again.container.querySelector(".naptap-item-value")?.textContent ?? "",
    /^12h 1min$/,
  );
  await act(async () => {
    again.root.unmount();
  });
});

test("a recent medicine row names the drug, not the generic title", async () => {
  const entries: LogEntry[] = [
    {
      id: "med",
      kind: "medicine",
      name: "Vitamina D",
      amount: 5,
      unit: "drops",
      at: new Date(2026, 8, 28, 9, 0, 0).toISOString(),
      note: "",
    },
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openInicio(container);
  assert.match(container.querySelector(".naptap-item")?.textContent ?? "", /Vitamina D/);
  await act(async () => {
    root.unmount();
  });
});

test("the day bar is still described when the wake window was over before today", async () => {
  // Now is 00:30 and the baby woke at 20:00, so the 2h 45min window ended yesterday: nothing to
  // draw today, but the sentence is still there for a screen reader.
  const late = new Date(2026, 8, 29, 0, 30, 0).getTime();
  const { container, root } = await renderSky(
    {
      ...emptyState(),
      baby: { name: "Isaac", birthDate: "2026-04-28" },
      entries: [sleepEntry("s1", new Date(2026, 8, 28, 18, 0, 0), new Date(2026, 8, 28, 20, 0, 0))],
    },
    late,
  );
  await openInicio(container);
  assert.ok(container.querySelector('[data-testid="sky-wake-band"]') === null);
  const stage = container.querySelector(".naptap-day-bar");
  assert.equal(stage?.getAttribute("role"), "img");
  assert.match(stage?.getAttribute("aria-label") ?? "", /Acordado há 4h 30min, para lá da janela de sono de 2h 45min/);
  await act(async () => {
    root.unmount();
  });
});

test("the day bar describes the wake window and says where awake time sits, with no clock time", async () => {
  const baby = { name: "Isaac", birthDate: "2026-04-28" };
  const awakeSince = (hour: number, minute: number) => ({
    ...emptyState(),
    baby,
    entries: [sleepEntry("s1", new Date(2026, 8, 28, 6, 0, 0), new Date(2026, 8, 28, hour, minute, 0))],
  });
  // Now is 12:00, on the day's first window: 2h in the reference at five months.
  const cases = [
    { woke: [10, 0], label: "Acordado há 2h, dentro da janela de sono de 2h." },
    { woke: [10, 45], label: "Acordado há 1h 15min, dentro da janela de sono de 2h." },
    { woke: [8, 0], label: "Acordado há 4h, para lá da janela de sono de 2h." },
  ];
  for (const { woke, label } of cases) {
    const { container, root } = await renderSky(awakeSince(woke[0], woke[1]));
    const stage = container.querySelector(".naptap-day-bar");
    assert.ok(stage);
    assert.equal(stage.getAttribute("role"), "img");
    assert.equal(stage.getAttribute("aria-label"), label);
    assert.doesNotMatch(stage.getAttribute("aria-label") ?? "", /\d{1,2}:\d{2}/);
    assert.ok(stage.querySelector('[data-testid="sky-wake-band"]'));
    await act(async () => {
      root.unmount();
    });
  }

  const en = await renderSky({ ...awakeSince(10, 0), locale: "en" });
  assert.equal(
    en.container.querySelector(".naptap-day-bar")?.getAttribute("aria-label"),
    "Awake for 2h, within the 2h wake window.",
  );
  await act(async () => {
    en.root.unmount();
  });
});

test("with no plan, the next sleep is an hour counted from the end of the last one, and follows Rotina's figures", async () => {
  const baby = { name: "Isaac", birthDate: "2026-04-28" };
  // A nap with no night logged: there is no hour to count a plan from.
  const entries = [
    { ...sleepEntry("s1", new Date(2026, 8, 28, 10, 0, 0), new Date(2026, 8, 28, 11, 0, 0)), sleepKind: "nap" } as LogEntry,
  ];
  const adjusted = await renderSky({
    ...emptyState(),
    baby,
    routine: [{ fromMonth: 5, wakeWindow: { min: 135, max: 150 } }],
    entries,
  });
  assert.ok(adjusted.container.querySelector(".naptap-plan") === null);
  assert.equal(
    adjusted.container.querySelector('[data-testid="next-sleep"]')?.textContent,
    "Próximo sono por volta das 13:30",
  );
  await act(async () => {
    adjusted.root.unmount();
  });
});

test("Hoje shows Plano de hoje in place of the cards and the next-sleep line", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    // Now is 12:00 and the first window at five months is 2h, so the nap is due then.
    entries: [sleepEntry("s1", new Date(2026, 8, 27, 20, 0, 0), new Date(2026, 8, 28, 10, 0, 0))],
  });
  const plan = container.querySelector(".naptap-plan");
  assert.ok(plan);
  assert.match(plan.textContent ?? "", /12:001\.ª soneca/);
  // Three naps of 1h from 12:00, each followed by the 2h45 of the other windows.
  assert.equal(plan.querySelector('[data-testid="plan-night"]')?.textContent, "23:15");
  // Under the tiles, which keep their place, and over the log.
  const tiles = container.querySelector(".naptap-quick");
  const log = container.querySelector(".naptap-list");
  assert.ok(tiles && log);
  assert.ok(tiles.compareDocumentPosition(plan) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.ok(plan.compareDocumentPosition(log) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  for (const id of ["nap-total", "bedtime", "next-sleep"]) {
    assert.ok(container.querySelector(`[data-testid="${id}"]`) === null, id);
  }
  await act(async () => {
    root.unmount();
  });
});

test("past the window, Hoje says when it ended instead of a next sleep already gone by", async () => {
  // Now is 12:00; woke at 08:00; the first window at five months is 2h, so it ended at 10:00.
  const late = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries: [sleepEntry("s1", new Date(2026, 8, 28, 6, 0, 0), new Date(2026, 8, 28, 8, 0, 0))],
  });
  assert.equal(
    late.container.querySelector('[data-testid="next-sleep"]')?.textContent,
    "A janela de sono terminou às 10:00",
  );
  assert.ok(late.container.querySelector(".naptap-plan"));
  assert.ok(late.container.querySelector('[data-testid="nap-total"]') === null);
  await act(async () => {
    late.root.unmount();
  });
});

test("in the night and without a birth date the cards stand in for the plan", async () => {
  const night = (end: Date | null) => [sleepEntry("s1", new Date(2026, 8, 27, 20, 0, 0), end)];
  const cases = [
    { birthDate: "2026-04-28", at: new Date(2026, 8, 28, 2, 0, 0).getTime(), entries: night(null), says: /Já começou$/ },
    { birthDate: null, at: nowMs, entries: night(new Date(2026, 8, 28, 7, 0, 0)), says: /—$/ },
  ];
  for (const { birthDate, at, entries, says } of cases) {
    const { container, root } = await renderSky({ ...emptyState(), baby: { name: "Isaac", birthDate }, entries }, at);
    assert.ok(container.querySelector(".naptap-plan") === null);
    assert.ok(container.querySelector('[data-testid="nap-total"]'));
    assert.match(container.querySelector('[data-testid="bedtime"]')?.textContent ?? "", says);
    await act(async () => {
      root.unmount();
    });
  }
});

test("there is no next sleep while asleep or without a birth date", async () => {
  const asleep = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries: [sleepEntry("s1", new Date(2026, 8, 28, 11, 0, 0), null)],
  });
  assert.ok(asleep.container.querySelector('[data-testid="next-sleep"]') === null);
  await act(async () => {
    asleep.root.unmount();
  });
  const unborn = await renderSky({
    ...emptyState(),
    entries: [sleepEntry("s1", new Date(2026, 8, 28, 6, 0, 0), new Date(2026, 8, 28, 10, 0, 0))],
  });
  assert.ok(unborn.container.querySelector('[data-testid="next-sleep"]') === null);
  await act(async () => {
    unborn.root.unmount();
  });
});

test("there is no state card, and Sono and Mamada lead the tiles", async () => {
  const { container, root } = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries: [
      sleepEntry("sleep-morning", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 10, 0, 0)),
    ],
  });
  await openInicio(container);
  assert.ok(container.querySelector(".sky-nowcard") === null);
  assert.ok(container.querySelector('[data-testid="sky-card-hide"]') === null);
  const orbs = [...container.querySelectorAll(".naptap-quick .naptap-tile")]
    .map((orb) => orb.querySelector(".naptap-tile-label")?.textContent)
    .slice(0, 5);
  assert.deepEqual(orbs, ["Sono", "Amamentação", "Fralda", "Remédio", "Saúde"]);
  await act(async () => {
    root.unmount();
  });
});

test("the Sono orb opens a panel that starts a sleep, and then wakes the baby", async () => {
  window.localStorage.clear();
  const wait = fakeClock();
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  const sleepOrb = () => container.querySelector('[data-testid="sky-orb-sleep"]');
  const sleepPanel = () => container.querySelector('[data-testid="sky-sleep-panel"]');
  assert.equal(sleepOrb()?.getAttribute("aria-expanded"), "false");
  await click(sleepOrb());
  assert.equal(getStore().entries.length, 0);
  assert.ok(sleepPanel());
  assert.equal(sleepOrb()?.getAttribute("aria-controls"), sleepPanel()?.id);
  await click(byText(container, "Dormir agora"));
  assert.equal(getStore().entries.length, 1);
  // A timer's panel stays open and now offers Acordou.
  assert.ok(sleepPanel());
  assert.ok(sleepOrb()?.hasAttribute("data-running"));
  wait(700);
  await click(byText(container, "Acordou"));
  const slept = getStore().entries[0];
  assert.ok(slept && slept.kind === "sleep" && slept.endedAt !== null);
  assert.ok(!sleepOrb()?.hasAttribute("data-running"));
  assert.ok(byText(container, "Dormir agora"));
  await act(async () => {
    root.unmount();
  });
});

test("the Mamada orb opens a panel that starts the suggested side and then ends the feed", async () => {
  const wait = fakeClock();
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries: [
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
    ],
  });
  await openInicio(container);
  const orb = () => container.querySelector('[data-testid="sky-orb-breast"]');
  const panel = () => container.querySelector('[data-testid="sky-breast-panel"]');
  assert.equal(orb()?.querySelector(".naptap-tile-label")?.textContent, "Amamentação");
  await click(orb());
  assert.equal(getStore().entries.length, 1);
  assert.ok(panel());
  assert.equal(orb()?.getAttribute("aria-expanded"), "true");
  // Both sides are offered; the next one is filled and says so.
  const sides = [...(panel()?.querySelectorAll(".naptap-button") ?? [])];
  assert.equal(sides.length, 2);
  const [left, right] = sides;
  assert.ok(left && right);
  assert.match(left.textContent ?? "", /^Esquerdo$/);
  assert.match(right.textContent ?? "", /Direito.*próximo lado/);
  assert.ok(right.classList.contains("naptap-button-primary"));
  assert.ok(!left.classList.contains("naptap-button-primary"));
  await click(right);
  assert.equal(getStore().entries.length, 2);
  // The panel stays open and now holds the feed's controls.
  assert.ok(panel());
  assert.ok(orb()?.hasAttribute("data-running"));
  const open = getStore().entries.find((entry) => entry.id !== "breast-done");
  assert.ok(open && open.kind === "breast" && open.runs[0]?.side === "right");

  // Feeding: the panel holds what the open card holds.
  const labels = [...(panel()?.querySelectorAll(".naptap-button") ?? [])].map((button) =>
    button.textContent?.trim(),
  );
  assert.deepEqual(labels, ["Parar D", "Retomar E"]);
  // Parar ends the feed and the panel stays, back on the two sides.
  wait(700);
  await click(byText(container, "Parar D"));
  const feed = getStore().entries.find((entry) => entry.id === open.id);
  assert.ok(feed && feed.kind === "breast");
  assert.ok(feed.endedAt !== null);
  assert.ok(!orb()?.hasAttribute("data-running"));
  assert.ok(panel());
  assert.deepEqual(
    [...(panel()?.querySelectorAll(".naptap-button") ?? [])].map((button) => button.textContent?.trim()),
    ["Esquerdopróximo lado", "Direito"],
  );
  window.localStorage.clear();
  await act(async () => {
    root.unmount();
  });
});

test("a feed left paused offers its side and Terminar, so it can still be ended", async () => {
  const started = new Date(2026, 8, 28, 11, 30, 0).toISOString();
  const { container, getStore, root } = await renderSky({
    ...emptyState(),
    entries: [
      {
        id: "feed-paused",
        kind: "breast",
        startedAt: started,
        endedAt: null,
        runs: [{ side: "left", startedAt: started, endedAt: new Date(2026, 8, 28, 11, 35, 0).toISOString() }],
        note: "",
      },
    ],
  });
  await openInicio(container);
  await click(container.querySelector('[data-testid="sky-orb-breast"]'));
  const panel = () => container.querySelector('[data-testid="sky-breast-panel"]');
  assert.deepEqual(
    [...(panel()?.querySelectorAll(".naptap-button") ?? [])].map((button) => button.textContent?.trim()),
    ["Retomar E", "Retomar D", "Terminar"],
  );
  await click(byText(container, "Terminar"));
  const feed = getStore().entries.find((entry) => entry.id === "feed-paused");
  assert.ok(feed && feed.kind === "breast" && feed.endedAt !== null);
  assert.ok(panel());
  window.localStorage.clear();
  await act(async () => {
    root.unmount();
  });
});

test("a second tap or Escape closes the Sono and Mamada panels, and only one panel is open", async () => {
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  const q = (id: string) => container.querySelector(`[data-testid="${id}"]`);
  await click(q("sky-orb-sleep"));
  assert.ok(q("sky-sleep-panel"));
  await click(q("sky-orb-sleep"));
  assert.ok(q("sky-sleep-panel") === null);
  assert.equal(q("sky-orb-sleep")?.getAttribute("aria-expanded"), "false");

  await click(q("sky-orb-diaper"));
  assert.ok(q("naptap-diaper-panel"));
  await click(q("sky-orb-sleep"));
  assert.ok(q("naptap-diaper-panel") === null);
  assert.ok(q("sky-sleep-panel"));
  await click(q("sky-orb-breast"));
  assert.ok(q("sky-sleep-panel") === null);
  assert.ok(q("sky-breast-panel"));
  assert.equal(q("sky-orb-breast")?.getAttribute("aria-controls"), q("sky-breast-panel")?.id);
  await click(q("sky-orb-diaper"));
  assert.ok(q("sky-breast-panel") === null);
  assert.ok(q("naptap-diaper-panel"));

  for (const [orb, panel] of [
    ["sky-orb-sleep", "sky-sleep-panel"],
    ["sky-orb-breast", "sky-breast-panel"],
  ]) {
    await click(q(orb));
    assert.ok(q(panel));
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
    });
    assert.ok(q(panel) === null);
  }
  assert.equal(getStore().entries.length, 0);

  window.localStorage.clear();
  await act(async () => {
    root.unmount();
  });
});

test("Mais detalhes in the Mamada and Sono panels opens the full logger", async () => {
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  const q = (id: string) => container.querySelector(`[data-testid="${id}"]`);
  await click(q("sky-orb-sleep"));
  // Awake, it opens a new sleep: one to type in, or Iniciar.
  await click(byText(q("sky-sleep-panel") ?? container, "Mais detalhes"));
  assert.ok(container.querySelector('[data-testid="naptap-edit"] .naptap-edit-icon.naptap-kind-sleep'));
  assert.ok(container.querySelector("#sleep-start"));
  assert.ok(container.querySelector('[data-testid="naptap-edit"] [data-action="trash"]') === null);
  await act(async () => {
    root.unmount();
  });

  const second = await renderSky(emptyState());
  await openInicio(second.container);
  await click(second.container.querySelector('[data-testid="sky-orb-breast"]'));
  const panel = second.container.querySelector('[data-testid="sky-breast-panel"]');
  await click(byText(panel ?? second.container, "Mais detalhes"));
  assert.ok(second.container.querySelector('[data-testid="sky-orb-breast"]') === null);
  assert.ok(second.container.querySelector('[data-testid="naptap-edit"] .naptap-edit-icon.naptap-kind-breast'));
  await act(async () => {
    second.root.unmount();
  });

  // During a feed (and a sleep), Mais detalhes opens the running entry, as its row does.
  const third = await renderSky({
    ...emptyState(),
    entries: [
      sleepEntry("sleep-open", new Date(2026, 8, 28, 11, 0, 0), null),
      {
        id: "feed-open",
        kind: "breast",
        startedAt: new Date(2026, 8, 28, 11, 30, 0).toISOString(),
        endedAt: null,
        runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 11, 30, 0).toISOString(), endedAt: null }],
        note: "",
      },
    ],
  });
  await openInicio(third.container);
  const tq = (id: string) => third.container.querySelector(`[data-testid="${id}"]`);
  await click(tq("sky-orb-breast"));
  await click(byText(tq("sky-breast-panel") ?? third.container, "Mais detalhes"));
  assert.ok(third.container.querySelector('[data-testid="naptap-edit"] [data-action="trash"]'));
  assert.ok(third.container.querySelector('[data-testid="naptap-edit"] .naptap-kind-breast'));
  await act(async () => {
    third.root.unmount();
  });
  const fourth = await renderSky({
    ...emptyState(),
    entries: [sleepEntry("sleep-open", new Date(2026, 8, 28, 11, 0, 0), null)],
  });
  await openInicio(fourth.container);
  const fq = (id: string) => fourth.container.querySelector(`[data-testid="${id}"]`);
  await click(fq("sky-orb-sleep"));
  assert.ok(byText(fq("sky-sleep-panel") ?? fourth.container, "Acordou"));
  await click(byText(fq("sky-sleep-panel") ?? fourth.container, "Mais detalhes"));
  assert.ok(fourth.container.querySelector('[data-testid="naptap-edit"] [data-action="trash"]'));
  assert.ok(fourth.container.querySelector('[data-testid="naptap-edit"] .naptap-kind-sleep'));
  window.localStorage.clear();
  await act(async () => {
    fourth.root.unmount();
  });
});

test("a double tap on Dormir agora leaves the sleep running, and a tap after the window stops it", async () => {
  const wait = fakeClock();
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  await click(container.querySelector('[data-testid="sky-orb-sleep"]'));
  const button = byText(container, "Dormir agora");
  assert.ok(button);
  await click(button);
  // The second tap lands on the same spot, which now reads Acordou.
  wait(120);
  await click(byText(container, "Acordou"));
  const [sleep] = getStore().entries;
  assert.equal(getStore().entries.length, 1);
  assert.ok(sleep && sleep.kind === "sleep" && sleep.endedAt === null);
  wait(700);
  await click(byText(container, "Acordou"));
  const stopped = getStore().entries[0];
  assert.ok(stopped && stopped.kind === "sleep" && stopped.endedAt !== null);
  // A double tap on Acordou does not start a new sleep either.
  wait(120);
  await click(byText(container, "Dormir agora"));
  assert.equal(getStore().entries.length, 1);
  await act(async () => {
    root.unmount();
  });
});

test("a double tap on a side leaves the feed running, and Parar goes through after the window", async () => {
  const wait = fakeClock();
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  await click(container.querySelector('[data-testid="sky-orb-breast"]'));
  await click(container.querySelector('[data-testid="sky-breast-panel"] [data-next]'));
  wait(120);
  await click(byText(container, "Parar E"));
  const feed = getStore().entries[0];
  assert.ok(feed && feed.kind === "breast" && feed.endedAt === null);
  wait(700);
  await click(byText(container, "Parar E"));
  const ended = getStore().entries[0];
  assert.ok(ended && ended.kind === "breast" && ended.endedAt !== null);
  await act(async () => {
    root.unmount();
  });
});

test("a double tap on the other side's button switches once, and a tap after the window switches again", async () => {
  const wait = fakeClock();
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  await click(container.querySelector('[data-testid="sky-orb-breast"]'));
  await click(container.querySelector('[data-testid="sky-breast-panel"] [data-next]'));
  // Past the window, so that the first tap is only the start of the feed.
  wait(700);
  await click(byText(container, "Retomar D"));
  const runsAfter = () => {
    const [entry] = getStore().entries;
    assert.ok(entry && entry.kind === "breast");
    return entry.runs;
  };
  assert.equal(runsAfter().length, 2);
  // The second tap lands on the same spot, which now reads Retomar E: it would switch back.
  wait(120);
  await click(byText(container, "Retomar E"));
  assert.equal(runsAfter().length, 2);
  assert.ok(runsAfter()[1]?.endedAt === null);
  // A switch after the window is deliberate.
  wait(700);
  await click(byText(container, "Retomar E"));
  assert.equal(runsAfter().length, 3);
  assert.ok(runsAfter().every((run) => run.endedAt === null || run.endedAt !== run.startedAt));
  await act(async () => {
    root.unmount();
  });
});

test("a stop the guard lets through is stamped after the start, though the shown clock has not ticked", async () => {
  const wait = fakeClock();
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  await click(container.querySelector('[data-testid="sky-orb-sleep"]'));
  await click(byText(container, "Dormir agora"));
  wait(700);
  await click(byText(container, "Acordou"));
  const [sleep] = getStore().entries;
  assert.ok(sleep && sleep.kind === "sleep" && sleep.endedAt !== null);
  assert.ok(Date.parse(sleep.endedAt) - Date.parse(sleep.startedAt) >= 700);
  await act(async () => {
    root.unmount();
  });
});

test("a double tap on a custom timer's Iniciar leaves it running", async () => {
  const wait = fakeClock();
  const { container, root, getStore } = await renderSky({
    ...emptyState(),
    eventTypes: [{ id: "tummy", name: "Barriga", icon: "star", timed: true }],
  });
  await openInicio(container);
  await click(byText(container, "Barriga"));
  await click(byText(container, "Iniciar"));
  wait(120);
  await click(byText(container, "Parar"));
  const [entry] = getStore().entries;
  assert.ok(entry && entry.kind === "custom" && entry.mode === "timer" && entry.endedAt === null);
  wait(700);
  await click(byText(container, "Parar"));
  const stopped = getStore().entries[0];
  assert.ok(stopped && stopped.kind === "custom" && stopped.mode === "timer" && stopped.endedAt !== null);
  await act(async () => {
    root.unmount();
  });
});

test("a name with replacement patterns is repeated as typed on the Registar de novo buttons", async () => {
  const name = "Tosse $& $' $$ $`";
  const { container, root } = await renderSky({
    ...emptyState(),
    eventTypes: [{ id: "cough", name, icon: "star", timed: false }],
    entries: [
      {
        id: "cough-1",
        kind: "custom",
        mode: "instant",
        typeId: "cough",
        at: new Date(2026, 8, 28, 9, 0, 0).toISOString(),
        note: "",
      } as LogEntry,
      {
        id: "health-1",
        kind: "health",
        title: "Febre $& $' $$",
        at: new Date(2026, 8, 28, 9, 30, 0).toISOString(),
        note: "",
      } as LogEntry,
    ],
  });
  await openInicio(container);
  const label = [...container.querySelectorAll(".naptap-tile-label")].find((item) => item.textContent === name);
  await click(label?.closest("button") ?? null);
  const repeat = container.querySelector('[data-testid="sky-custom-confirm"]');
  assert.equal(
    repeat?.textContent?.trim(),
    t("pt", "action.repeatNamed").replace("{name}", () => name),
  );
  await click(container.querySelector('[data-testid="sky-orb-health"]'));
  assert.equal(
    container.querySelector('[data-testid="sky-health-confirm"]')?.textContent?.trim(),
    t("pt", "action.repeatNamed").replace("{name}", () => "Febre $& $' $$"),
  );
  await act(async () => {
    root.unmount();
  });
});

test("with no night logged, Hoje's cards add up the naps and ask for it; rows say Dia or Ativo", async () => {
  const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute);
  const marked = (id: string, start: Date, end: Date | null, sleepKind: "nap" | "night"): LogEntry => ({
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    sleepKind,
    note: "",
  });
  const entries: LogEntry[] = [
    marked("nap-1", at(8, 43), at(9, 52), "nap"),
    // Unpicked: titled Soneca by its hour, the page shows Soneca, and it counts.
    sleepEntry("nap-2", at(10, 30), at(11, 0)),
    marked("nap-3", at(11, 15), null, "nap"),
  ];
  const { container, root } = await renderSky({
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries,
  });
  await openInicio(container);
  // 69 minutes, the unpicked 30 and the running 45: 2h 24min over three naps.
  const naps = container.querySelector('[data-testid="nap-total"]')?.textContent ?? "";
  assert.match(naps, /Soneca total/);
  assert.match(naps, /2h 24min · 3 sonecas/);
  // Five months: 2h30 – 3h30 of naps. Under the minimum, the card says so and what is left.
  assert.match(naps, /Mín\. 2h 30min · sobra 1h 6min/);
  assert.equal(container.querySelector('[data-testid="nap-total"]')?.getAttribute("data-place"), "under");
  const night = container.querySelector('[data-testid="bedtime"]')?.textContent ?? "";
  assert.match(night, /Entrada sono noturno/);
  assert.match(night, /—Registe o sono da noite$/);
  const tags = [...container.querySelectorAll(".naptap-item .naptap-sleep-tag")].map((node) =>
    node.textContent?.trim(),
  );
  assert.deepEqual(tags, ["Ativo", "Dia", "Dia"]);
  const glyphs = [...container.querySelectorAll(".naptap-item .naptap-glyph-sleep")].map((node) =>
    ["is-nap", "is-night", "is-active"].filter((name) => node.classList.contains(name)).join(" "),
  );
  assert.deepEqual(glyphs, ["is-nap is-active", "is-nap", "is-nap"]);
  await act(async () => {
    root.unmount();
  });
});
