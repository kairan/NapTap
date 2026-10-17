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

async function renderSky(initial: DaybookState, at: number = nowMs): Promise<{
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
  initial: DaybookState;
  at: number;
  onStore?: (read: () => DaybookState) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    onStore?.(() => storeRef.current);
  }, [onStore]);
  const api: DaybookApi = {
    now: at,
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

test("awake after completed sleep shows live state, typical hint, and Sono starts sleep with no toast", async () => {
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
  assert.match(status.textContent ?? "", /acordado há/);
  assert.ok(status.getAttribute("aria-label") === null);
  // The minutes sit beside the live region, not in it, so they change without a word.
  assert.doesNotMatch(status.textContent ?? "", /\d/);
  assert.match(container.querySelector(".sky-center")?.textContent ?? "", /\d/);
  const hint = container.querySelector('[data-testid="sky-hint"]');
  assert.ok(hint);
  const hintText = hint.textContent ?? "";
  assert.match(hintText, /típico/);
  assert.match(hintText, /5 meses/);
  assert.match(hintText, /1h 45min/);
  assert.match(hintText, /2h 15min/);
  assert.doesNotMatch(hintText, /\d{1,2}:\d{2}/);
  const countBefore = getStore().entries.length;
  const sono = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Sono",
  );
  assert.ok(sono);
  await act(async () => {
    (sono as HTMLElement).click();
  });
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

test("breast quick action shows próximo and next side name", async () => {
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
      (button.textContent ?? "").includes("Mamada Direito") &&
      (button.textContent ?? "").includes("próximo"),
  );
  assert.ok(nextRight);
  await act(async () => {
    root.unmount();
  });
});

test("a brand-new log has no empty meta line under the number", async () => {
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  assert.ok(container.querySelector(".sky-center-meta") === null);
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

test("medicine and diaper confirm panels close each other", async () => {
  const prior: DaybookEntry = {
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
  assert.ok(container.querySelector('[data-testid="sky-diaper-panel"]'));
  await act(async () => {
    (medicine as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="sky-diaper-panel"]') === null);
  assert.ok(container.querySelector('[data-testid="sky-medicine-panel"]'));
  await act(async () => {
    (diaper as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-testid="sky-medicine-panel"]') === null);
  assert.ok(container.querySelector('[data-testid="sky-diaper-panel"]'));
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
  assert.ok(container.querySelector('[data-testid="sky-diaper-panel"]'));
  const wet = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Molhada",
  );
  assert.ok(wet);
  await act(async () => {
    (wet as HTMLElement).click();
  });
  assert.equal(getStore().entries.filter((e) => e.kind === "diaper").length, 1);
  assert.ok(container.querySelector('[data-testid="sky-diaper-panel"]') === null);
  assert.equal(orb.getAttribute("aria-expanded"), "false");
  await act(async () => {
    root.unmount();
  });
});

test("orb names match the visible labels, and form orbs open a dialog", async () => {
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  // Sono and Mamada are the two big buttons; they are not repeated as orbs.
  assert.ok(container.querySelector('[data-action="open-form-sleep"]') === null);
  assert.ok(container.querySelector('[data-action="open-form-breast"]') === null);
  assert.deepEqual(
    [...container.querySelectorAll(".sky-quick .sky-q-label")].map((label) =>
      label.textContent?.trim(),
    ),
    ["Fralda", "Remédio", "Saúde", "Novo tipo"],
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
  assert.ok(container.querySelector(".sky-arc"));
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
  const hint = () => picker.querySelector(".sky-muted")?.textContent;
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
    assert.equal(container.querySelector(".sky-live-num")?.textContent, expected);
    assert.equal(container.querySelector(".sky-li-val")?.textContent, row);
    assert.doesNotMatch(container.querySelector(".sky-center")?.textContent ?? "", /\d\s?sec?\b/);
    await act(async () => {
      root.unmount();
    });
  }
});

test("the recent list shows today's six latest rows, newest first", async () => {
  // Eight naps between 00:30 and 11:00 today, 90 minutes apart.
  const midnight = new Date(2026, 8, 28, 0, 0, 0).getTime();
  const naps = Array.from({ length: 8 }, (_, index) => {
    const start = midnight + (30 + index * 90) * 60_000;
    return sleepEntry(`nap-${index}`, new Date(start), new Date(start + 30 * 60_000));
  });
  const { container, root } = await renderSky({ ...emptyState(), entries: naps });
  await openInicio(container);
  const clocks = [...container.querySelectorAll(".sky-li small")].map((node) =>
    node.textContent?.trim(),
  );
  // The latest six, newest first; the two oldest naps (00:30 and 02:00) are cut.
  assert.deepEqual(clocks, ["11:00", "09:30", "08:00", "06:30", "05:00", "03:30"]);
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
  assert.equal(container.querySelectorAll(".sky-li-val").length, 1);
  assert.equal(container.querySelector(".sky-li-val")?.textContent, "0 s");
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
  const stops = container.querySelectorAll(".sky-li-stop");
  assert.equal(stops.length, 1);
  assert.equal(stops[0]?.getAttribute("aria-label"), "Acordou");
  assert.ok(stops[0]?.closest(".sky-li")?.textContent?.includes("11:00"));
  // The stop sits beside the row's open button, never inside it.
  assert.ok(!stops[0]?.closest(".sky-li-open"));
  await click(stops[0] ?? null);
  const stored = getStore().entries.find((entry) => entry.id === "open");
  assert.ok(stored?.kind === "sleep" && stored.endedAt !== null);
  assert.equal(container.querySelectorAll(".sky-li-stop").length, 0);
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
  assert.equal(container.querySelector(".sky-li-val")?.textContent, "40 s");
  const stop = container.querySelector(".sky-li-stop");
  assert.equal(stop?.getAttribute("aria-label"), "Terminar");
  await click(stop);
  const stored = getStore().entries[0];
  assert.ok(stored?.kind === "breast" && stored.endedAt !== null);
  assert.equal(container.querySelectorAll(".sky-li-stop").length, 0);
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
  assert.ok(container.querySelector(".sky-center [aria-live]") === null);
  assert.ok(container.querySelector(".sky-live-num"));
  assert.equal(regions[0].contains(container.querySelector(".sky-live-num")), false);
  await act(async () => {
    root.unmount();
  });
});

test("the orb row turns a vertical wheel into sideways scroll and marks hidden edges", async () => {
  const { container, root } = await renderSky(emptyState());
  const row = container.querySelector(".sky-quick") as HTMLElement | null;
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

test("the arc shows the typical band when awake, was-awake when asleep, and side times when feeding", async () => {
  const awake = {
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries: [sleepEntry("s1", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 10, 0, 0))],
  };
  const a = await renderSky(awake);
  assert.ok(a.container.querySelector('[data-testid="sky-wake-band"]'));
  assert.ok(a.container.querySelector('[data-testid="sky-gauge"]') === null);
  assert.ok(a.container.querySelector('[data-testid="sky-hint"]'));
  await act(async () => {
    a.root.unmount();
  });

  const asleep = {
    ...awake,
    entries: [...awake.entries, { ...sleepEntry("s2", new Date(2026, 8, 28, 11, 0, 0), null) }],
  };
  const s = await renderSky(asleep);
  assert.ok(s.container.querySelector('[data-testid="sky-wake-band"]') === null);
  assert.match(
    s.container.querySelector('[data-testid="sky-was-awake"]')?.textContent ?? "",
    /1h/,
  );
  await act(async () => {
    s.root.unmount();
  });
});

test("a night that began yesterday keeps its real start and shows only today's slice", async () => {
  const entries = [
    sleepEntry(
      "night",
      new Date(2026, 8, 27, 22, 0, 0),
      new Date(2026, 8, 28, 7, 0, 0),
    ),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openInicio(container);
  const row = container.querySelector(".sky-li");
  assert.ok(row);
  assert.match(row.textContent ?? "", /22:00/);
  assert.doesNotMatch(row.textContent ?? "", /00:00/);
  assert.match(row.querySelector(".sky-li-val")?.textContent ?? "", /^7h$/);
  await act(async () => {
    root.unmount();
  });
});

test("an overnight row leaves its share of the pause out and counts seconds while it runs", async () => {
  // Asleep since 22:00 yesterday, paused for an hour; the clock is 12:00. Today holds 12 of
  // the 14 hours, so today takes 12/14 of the hour off.
  const open: DaybookEntry = {
    ...(sleepEntry("night", new Date(2026, 8, 27, 22, 0, 0), null) as Extract<
      DaybookEntry,
      { kind: "sleep" }
    >),
    pausedMs: 3_600_000,
  };
  const { container, root } = await renderSky({ ...emptyState(), entries: [open] });
  await openInicio(container);
  const value = container.querySelector(".sky-li-val")?.textContent ?? "";
  assert.equal(value, "11h 8min");
  await act(async () => {
    root.unmount();
  });
  // A night that began half a minute before midnight holds exactly today's 12 hours.
  const shortNight = sleepEntry("short", new Date(2026, 8, 27, 23, 59, 30), null);
  const again = await renderSky({ ...emptyState(), entries: [shortNight] });
  await openInicio(again.container);
  assert.match(again.container.querySelector(".sky-li-val")?.textContent ?? "", /^12h$/);
  await act(async () => {
    again.root.unmount();
  });
});

test("a recent medicine row names the drug, not the generic title", async () => {
  const entries: DaybookEntry[] = [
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
  assert.match(container.querySelector(".sky-li")?.textContent ?? "", /Vitamina D/);
  await act(async () => {
    root.unmount();
  });
});

test("a feed over an open sleep keeps Acordou on the card", async () => {
  const entries: DaybookEntry[] = [
    sleepEntry("sleep-open", new Date(2026, 8, 28, 10, 0, 0), null),
    {
      id: "feed-open",
      kind: "breast",
      startedAt: new Date(2026, 8, 28, 11, 30, 0).toISOString(),
      endedAt: null,
      runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 11, 30, 0).toISOString(), endedAt: null }],
      note: "",
    },
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  await openInicio(container);
  const still = container.querySelector('[data-testid="sky-still-asleep"]');
  assert.ok(still);
  assert.match(still.textContent ?? "", /10:00/);
  assert.match(still.querySelector("button")?.textContent ?? "", /Acordou/);
  await act(async () => {
    root.unmount();
  });
});

test("the arc is still described when the typical band falls after midnight", async () => {
  // Now is 23:30 and the baby woke at 22:30, so the 1h 45min – 2h 15min band starts at 00:15
  // tomorrow: nothing to draw today, but the sentence is still there for a screen reader.
  const late = new Date(2026, 8, 28, 23, 30, 0).getTime();
  const { container, root } = await renderSky(
    {
      ...emptyState(),
      baby: { name: "Isaac", birthDate: "2026-04-28" },
      entries: [sleepEntry("s1", new Date(2026, 8, 28, 21, 0, 0), new Date(2026, 8, 28, 22, 30, 0))],
    },
    late,
  );
  await openInicio(container);
  assert.ok(container.querySelector('[data-testid="sky-wake-band"]') === null);
  const stage = container.querySelector(".sky-arc-stage");
  assert.equal(stage?.getAttribute("role"), "img");
  assert.match(stage?.getAttribute("aria-label") ?? "", /Acordado há 1h, antes do típico/);
  await act(async () => {
    root.unmount();
  });
});

test("the arc describes the typical band and says where awake time sits, with no clock time", async () => {
  const baby = { name: "Isaac", birthDate: "2026-04-28" };
  const awakeSince = (hour: number, minute: number) => ({
    ...emptyState(),
    baby,
    entries: [sleepEntry("s1", new Date(2026, 8, 28, 6, 0, 0), new Date(2026, 8, 28, hour, minute, 0))],
  });
  // Now is 12:00. The typical band at five months is 1h 45min – 2h 15min.
  const cases = [
    { woke: [10, 0], label: "Acordado há 2h, dentro do típico (1h 45min – 2h 15min)." },
    { woke: [10, 45], label: "Acordado há 1h 15min, antes do típico (1h 45min – 2h 15min)." },
    { woke: [8, 0], label: "Acordado há 4h, depois do típico (1h 45min – 2h 15min)." },
  ];
  for (const { woke, label } of cases) {
    const { container, root } = await renderSky(awakeSince(woke[0], woke[1]));
    const stage = container.querySelector(".sky-arc-stage");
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
    en.container.querySelector(".sky-arc-stage")?.getAttribute("aria-label"),
    "Awake for 2h, within the typical 1h 45min – 2h 15min.",
  );
  await act(async () => {
    en.root.unmount();
  });
});

test("the card folds away with its chevron, Sono and Mamada lead the orb row, and it is remembered", async () => {
  window.localStorage.clear();
  const state: DaybookState = {
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-04-28" },
    entries: [
      sleepEntry("sleep-morning", new Date(2026, 8, 28, 8, 0, 0), new Date(2026, 8, 28, 10, 0, 0)),
    ],
  };
  const first = await renderSky(state);
  await openInicio(first.container);
  // Open by default: the card holds Sono and Mamada, and the orb row has neither.
  assert.ok(first.container.querySelector(".sky-nowcard"));
  assert.ok(first.container.querySelector('[data-testid="sky-orb-sleep"]') === null);
  const hide = first.container.querySelector('[data-testid="sky-card-hide"]');
  assert.equal(hide?.getAttribute("aria-label"), "Esconder o cartão");
  assert.equal(hide?.getAttribute("aria-expanded"), "true");

  await click(hide ?? null);
  assert.ok(first.container.querySelector(".sky-nowcard") === null);
  assert.ok(first.container.querySelector('[data-testid="sky-hint"]') === null);
  const orbs = [...first.container.querySelectorAll(".sky-quick .sky-q")].map((orb) =>
    orb.querySelector(".sky-q-label")?.textContent,
  );
  assert.deepEqual(orbs.slice(0, 5), ["Sono", "Mamada", "Fralda", "Remédio", "Saúde"]);

  // The Sono orb opens a panel, like Fralda; the panel's button does what the card's did.
  const sleepOrb = () => first.container.querySelector('[data-testid="sky-orb-sleep"]');
  const sleepPanel = () => first.container.querySelector('[data-testid="sky-sleep-panel"]');
  assert.equal(sleepOrb()?.getAttribute("aria-expanded"), "false");
  const before = first.getStore().entries.length;
  await click(sleepOrb());
  assert.equal(first.getStore().entries.length, before);
  assert.ok(sleepPanel());
  assert.equal(sleepOrb()?.getAttribute("aria-expanded"), "true");
  assert.equal(sleepOrb()?.getAttribute("aria-controls"), sleepPanel()?.id);
  await click(byText(first.container, "Dormir agora"));
  assert.equal(first.getStore().entries.length, before + 1);
  // A timer's panel stays open and now offers Acordou.
  assert.ok(sleepPanel());
  assert.ok(sleepOrb()?.hasAttribute("data-running"));
  assert.equal(sleepOrb()?.querySelector(".sky-q-label")?.textContent, "Sono");
  await click(byText(first.container, "Acordou"));
  const slept = first.getStore().entries.find((entry) => entry.kind === "sleep" && entry.id !== "sleep-morning");
  assert.ok(slept && slept.kind === "sleep" && slept.endedAt !== null);
  assert.ok(!sleepOrb()?.hasAttribute("data-running"));
  assert.ok(sleepPanel());
  assert.ok(byText(first.container, "Dormir agora"));
  await act(async () => {
    first.root.unmount();
  });

  // A later visit starts folded; the chevron brings the card back and the orbs go.
  const second = await renderSky(state);
  await openInicio(second.container);
  assert.ok(second.container.querySelector(".sky-nowcard") === null);
  const show = second.container.querySelector('[data-testid="sky-card-show"]');
  assert.equal(show?.getAttribute("aria-label"), "Mostrar o cartão");
  await click(show ?? null);
  assert.ok(second.container.querySelector(".sky-nowcard"));
  assert.ok(second.container.querySelector('[data-testid="sky-orb-sleep"]') === null);
  assert.ok(window.localStorage.getItem("naptap.sky.nowCardHidden") === null);
  await act(async () => {
    second.root.unmount();
  });
});

test("folded, the Mamada orb opens a panel that starts the suggested side and then ends the feed", async () => {
  window.localStorage.setItem("naptap.sky.nowCardHidden", "1");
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
  assert.equal(orb()?.querySelector(".sky-q-label")?.textContent, "Mamada");
  await click(orb());
  assert.equal(getStore().entries.length, 1);
  assert.ok(panel());
  assert.equal(orb()?.getAttribute("aria-expanded"), "true");
  // Both sides are offered; the next one is filled and says so.
  const sides = [...(panel()?.querySelectorAll(".sky-btn") ?? [])];
  assert.equal(sides.length, 2);
  const [left, right] = sides;
  assert.ok(left && right);
  assert.match(left.textContent ?? "", /^Esquerdo$/);
  assert.match(right.textContent ?? "", /Direito.*próximo lado/);
  assert.ok(right.classList.contains("sky-btn-pri"));
  assert.ok(!left.classList.contains("sky-btn-pri"));
  await click(right);
  assert.equal(getStore().entries.length, 2);
  // The panel stays open and now holds the feed's controls.
  assert.ok(panel());
  assert.ok(orb()?.hasAttribute("data-running"));
  const open = getStore().entries.find((entry) => entry.id !== "breast-done");
  assert.ok(open && open.kind === "breast" && open.runs[0]?.side === "right");

  // Feeding: the panel holds what the open card holds.
  const labels = [...(panel()?.querySelectorAll(".sky-btn") ?? [])].map((button) =>
    button.textContent?.trim(),
  );
  assert.deepEqual(labels, ["Parar D", "E ▶"]);
  // Parar ends the feed and the panel stays, back on the two sides.
  await click(byText(container, "Parar D"));
  const feed = getStore().entries.find((entry) => entry.id === open.id);
  assert.ok(feed && feed.kind === "breast");
  assert.ok(feed.endedAt !== null);
  assert.ok(!orb()?.hasAttribute("data-running"));
  assert.ok(panel());
  assert.deepEqual(
    [...(panel()?.querySelectorAll(".sky-btn") ?? [])].map((button) => button.textContent?.trim()),
    ["Esquerdopróximo lado", "Direito"],
  );
  window.localStorage.clear();
  await act(async () => {
    root.unmount();
  });
});

test("folded, a feed left paused offers its side and Terminar, so it can still be ended", async () => {
  window.localStorage.setItem("naptap.sky.nowCardHidden", "1");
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
    [...(panel()?.querySelectorAll(".sky-btn") ?? [])].map((button) => button.textContent?.trim()),
    ["E ▶", "D ▶", "Terminar"],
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

test("folded, a second tap or Escape closes the Sono and Mamada panels, and only one panel is open", async () => {
  window.localStorage.setItem("naptap.sky.nowCardHidden", "1");
  const { container, root, getStore } = await renderSky(emptyState());
  await openInicio(container);
  const q = (id: string) => container.querySelector(`[data-testid="${id}"]`);
  await click(q("sky-orb-sleep"));
  assert.ok(q("sky-sleep-panel"));
  await click(q("sky-orb-sleep"));
  assert.ok(q("sky-sleep-panel") === null);
  assert.equal(q("sky-orb-sleep")?.getAttribute("aria-expanded"), "false");

  await click(q("sky-orb-diaper"));
  assert.ok(q("sky-diaper-panel"));
  await click(q("sky-orb-sleep"));
  assert.ok(q("sky-diaper-panel") === null);
  assert.ok(q("sky-sleep-panel"));
  await click(q("sky-orb-breast"));
  assert.ok(q("sky-sleep-panel") === null);
  assert.ok(q("sky-breast-panel"));
  assert.equal(q("sky-orb-breast")?.getAttribute("aria-controls"), q("sky-breast-panel")?.id);
  await click(q("sky-orb-diaper"));
  assert.ok(q("sky-breast-panel") === null);
  assert.ok(q("sky-diaper-panel"));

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

  // Unfolding the card takes the Sono and Mamada panels with their orbs.
  await click(q("sky-orb-sleep"));
  await click(q("sky-card-show"));
  assert.ok(q("sky-sleep-panel") === null);
  await click(q("sky-card-hide"));
  assert.ok(q("sky-sleep-panel") === null);
  window.localStorage.clear();
  await act(async () => {
    root.unmount();
  });
});

test("folded, Mais detalhes in the Mamada panel, and in the Sono panel during a sleep, opens the full logger", async () => {
  window.localStorage.setItem("naptap.sky.nowCardHidden", "1");
  const { container, root } = await renderSky(emptyState());
  await openInicio(container);
  const q = (id: string) => container.querySelector(`[data-testid="${id}"]`);
  await click(q("sky-orb-sleep"));
  // A new sleep only has Iniciar, so there is no form to open from here.
  assert.ok(byText(q("sky-sleep-panel") ?? container, "Mais detalhes") === null);
  await act(async () => {
    root.unmount();
  });

  const second = await renderSky(emptyState());
  await openInicio(second.container);
  await click(second.container.querySelector('[data-testid="sky-orb-breast"]'));
  const panel = second.container.querySelector('[data-testid="sky-breast-panel"]');
  await click(byText(panel ?? second.container, "Mais detalhes"));
  assert.ok(second.container.querySelector('[data-testid="sky-orb-breast"]') === null);
  assert.ok(second.container.querySelector('[data-testid="sky-edit"] .sky-ed-ic.sky-k-breast'));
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
  assert.ok(third.container.querySelector('[data-testid="sky-edit"] [data-action="trash"]'));
  assert.ok(third.container.querySelector('[data-testid="sky-edit"] .sky-k-breast'));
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
  assert.ok(fourth.container.querySelector('[data-testid="sky-edit"] [data-action="trash"]'));
  assert.ok(fourth.container.querySelector('[data-testid="sky-edit"] .sky-k-sleep'));
  window.localStorage.clear();
  await act(async () => {
    fourth.root.unmount();
  });
});
