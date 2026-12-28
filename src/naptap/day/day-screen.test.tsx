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
import { nowScrollTop, placeSpans } from "./journal-placement";
import type { JournalEventRow } from "@/naptap/domain/journal-layout.ts";
import { AppShell } from "@/naptap/shell";
import { emptyState } from "@/naptap/storage/storage.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { LogEntry, LogState, SleepKind } from "@/naptap/domain/types.ts";
import { startSleep } from "@/naptap/domain/log/test-support.ts";

const style = document.createElement("style");
style.textContent =
  readStylesheets();
document.head.appendChild(style);

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();

afterEach(() => {
  vi.useRealTimers();
});

function sleepEntry(
  id: string,
  start: Date,
  end: Date | null,
  sleepKind?: SleepKind,
): LogEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    ...(sleepKind ? { sleepKind } : {}),
    note: "",
  };
}

async function renderSky(initial: LogState, at = nowMs): Promise<{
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
  at = nowMs,
  onStore,
}: {
  initial: LogState;
  at?: number;
  onStore?: (read: () => LogState) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    onStore?.(() => storeRef.current);
  }, [onStore]);
  const api: LogApi = {
    now: at,
    readNow: () => at,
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
      return commitState(storeRef.current, recipe, save, new Date(at)).outcome;
    },
  };
  return (
    <LogTestProvider value={api}>
      <AppShell />
    </LogTestProvider>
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

test("today's track shows when the next sleep is due, as Hoje does, once there is a birth date", async () => {
  // Woke from a nap at 14:00, 5 months old: the reference wake window is 2h45.
  const entries = [sleepEntry("nap", new Date(2026, 8, 28, 13, 0, 0), new Date(2026, 8, 28, 14, 0, 0))];
  const withBirth = { ...emptyState(), baby: { name: "Isaac", birthDate: "2026-04-28" }, entries };
  const { container, root } = await renderSky(withBirth);
  const band = container.querySelector<HTMLElement>('[data-testid="sky-next-sleep"]');
  assert.ok(band);
  assert.match(band.textContent ?? "", /Próximo sono 16:45/);
  assert.equal(band.getAttribute("aria-label"), "Próximo sono por volta das 16:45");
  await act(async () => {
    root.unmount();
  });

  const withoutBirth = await renderSky({ ...emptyState(), entries });
  assert.ok(withoutBirth.container.querySelector('[data-testid="sky-next-sleep"]') === null);
  await act(async () => {
    withoutBirth.root.unmount();
  });
});

test("a short awake-for gap puts its label and duration on one line", async () => {
  const short = [
    sleepEntry("sleep-short", new Date(2026, 8, 28, 13, 0, 0), new Date(2026, 8, 28, 14, 13, 0)),
  ];
  const a = await renderSky({ ...emptyState(), entries: short });
  const shortGap = a.container.querySelector('[data-gap-tonow="true"]');
  assert.ok(shortGap);
  // 47 minutes is about 34px at 44px an hour: too low for two lines, so the block says so.
  assert.ok(shortGap.classList.contains("is-short"));
  assert.match(shortGap.textContent ?? "", /acordado há\s*47min/);
  await act(async () => {
    a.root.unmount();
  });

  const long = [
    sleepEntry("sleep-long", new Date(2026, 8, 28, 9, 0, 0), new Date(2026, 8, 28, 10, 0, 0)),
  ];
  const b = await renderSky({ ...emptyState(), entries: long });
  const longGap = b.container.querySelector('[data-gap-tonow="true"]');
  assert.ok(longGap);
  assert.equal(longGap.classList.contains("is-short"), false);
  await act(async () => {
    b.root.unmount();
  });

  const hourAwake = [
    sleepEntry("sleep-hour", new Date(2026, 8, 28, 12, 0, 0), new Date(2026, 8, 28, 13, 59, 0)),
  ];
  const c = await renderSky({ ...emptyState(), entries: hourAwake });
  const hourGap = c.container.querySelector('[data-gap-tonow="true"]');
  assert.ok(hourGap);
  assert.equal(hourGap.classList.contains("is-short"), false);
  assert.match(hourGap.textContent ?? "", /acordado há\s*1h 1min/);
  await act(async () => {
    c.root.unmount();
  });
});

test("the Registar tiles name their language, so a long word hyphenates by it", async () => {
  const { container, root } = await renderSky(emptyState());
  const open = container.querySelector<HTMLElement>('button[aria-expanded="false"]');
  assert.ok(open);
  await act(async () => {
    open.click();
  });
  const grid = container.querySelector(".naptap-add-grid");
  assert.equal(grid?.getAttribute("lang"), "pt");
  assert.match(grid?.textContent ?? "", /Remédio/);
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
  assert.match(block.textContent ?? "", /Soneca/);
  await act(async () => {
    (block as HTMLElement).click();
  });
  assert.match(container.querySelector("h1")?.textContent ?? "", /Sono/);
  assert.equal(
    [...container.querySelectorAll("button")].some(
      (button) => button.textContent?.trim() === "Conta",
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
  assert.ok(container.querySelector('[data-entry-id="sleep-27"]') === null);
  const weekGroup = container.querySelector('[role="group"][aria-label="Dia"]');
  assert.ok(weekGroup);
  const weekButtons = [...weekGroup.querySelectorAll("button")];
  assert.equal(weekButtons.length, 7);
  await act(async () => {
    (weekButtons[5] as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-entry-id="sleep-27"]'));
  assert.ok(container.querySelector('[data-entry-id="sleep-28"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("the day strip reaches back to the first logged day, so an older day is one tap away", async () => {
  const entries = [
    sleepEntry("sleep-old", new Date(2026, 8, 5, 20, 0, 0), new Date(2026, 8, 5, 21, 0, 0)),
    sleepEntry("sleep-28", new Date(2026, 8, 28, 10, 0, 0), new Date(2026, 8, 28, 11, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  const strip = container.querySelector('[role="group"][aria-label="Dia"]');
  assert.ok(strip);
  const buttons = [...strip.querySelectorAll("button")];
  assert.equal(buttons.length, 24);
  assert.equal(buttons[0].querySelector("b")?.textContent, "5");
  // The oldest chip names its month instead of a weekday, and every chip has its full date.
  assert.equal(buttons[0].querySelector("small")?.textContent, "set");
  assert.match(buttons[0].getAttribute("aria-label") ?? "", /5 de setembro/);
  assert.equal(buttons[1].querySelector("small")?.textContent, "dom");
  await act(async () => {
    (buttons[0] as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-entry-id="sleep-old"]'));
  await act(async () => {
    root.unmount();
  });
});

test("stopping open sleep keeps the clock sky and adds no entries", async () => {
  const start = new Date(2026, 8, 28, 14, 0, 0);
  const initial = startSleep(emptyState(), start);
  const { container, root, getStore } = await renderSky(initial);
  const main = mainEl(container);
  assert.match(main.className, /sky-day/);
  assert.doesNotMatch(main.className, /sky-night/);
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
    (button) => button.textContent?.trim() === "Hoje",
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
  const fab = container.querySelector("button.naptap-fab") as HTMLElement | null;
  assert.ok(fab);
  await act(async () => {
    fab.click();
  });
  assert.ok(container.querySelector(".naptap-journal.is-open-sheet"));
  const items = [...container.querySelectorAll(".naptap-sheet button")];
  assert.deepEqual(
    items.map((item) => item.textContent?.trim()),
    ["Sono", "Amamentação", "Fralda", "Remédio", "Saúde", "Novo tipo"],
  );
  assert.deepEqual(
    items.slice(0, 5).map((item) => item.getAttribute("aria-label")),
    ["Sono", "Amamentação", "Fralda", "Remédio", "Saúde"],
  );
  await act(async () => {
    root.unmount();
  });
});

test("the Dia view button gives way to the + sheet like the tab bar does", async () => {
  const { container, root } = await renderSky(emptyState());
  const seg = container.querySelector('[data-testid="sky-view-switch"]') as HTMLElement | null;
  assert.ok(seg);
  await act(async () => {
    (container.querySelector("button.naptap-fab") as HTMLElement).click();
  });
  assert.equal(getComputedStyle(seg).visibility, "hidden");
  assert.equal(
    getComputedStyle(container.querySelector("nav.naptap-nav") as Element).visibility,
    "hidden",
  );
  await act(async () => {
    root.unmount();
  });
});

test("the + sheet is a modal dialog: focus moves in, Escape closes it, tabs leave the tab order", async () => {
  const { container, root } = await renderSky(emptyState());
  const fab = container.querySelector("button.naptap-fab") as HTMLElement | null;
  assert.ok(fab);
  await act(async () => {
    fab.click();
  });
  const sheet = container.querySelector(".naptap-sheet");
  assert.ok(sheet);
  assert.equal(sheet.getAttribute("role"), "dialog");
  assert.equal(sheet.getAttribute("aria-modal"), "true");
  assert.ok(sheet.contains(document.activeElement));
  assert.equal(getComputedStyle(container.querySelector(".naptap-nav") as Element).visibility, "hidden");
  await act(async () => {
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
  });
  assert.ok(container.querySelector(".naptap-sheet") === null);
  assert.equal(document.activeElement, fab);
  await act(async () => {
    root.unmount();
  });
});

test("Tab cannot leave the + sheet: the page behind is inert and Tab wraps at both ends", async () => {
  const { container, root } = await renderSky(emptyState());
  const fab = container.querySelector("button.naptap-fab") as HTMLElement;
  await act(async () => {
    fab.click();
  });
  const sheet = container.querySelector(".naptap-sheet") as HTMLElement;
  const journal = container.querySelector(".naptap-journal") as HTMLElement;
  // Everything but the sheet and its dim is inert, up to the body; the dim still takes a tap.
  for (const el of journal.children) {
    const live = el === sheet || el.classList.contains("naptap-sheet-bg");
    assert.equal(el.hasAttribute("inert"), !live, el.className);
  }
  assert.ok(fab.hasAttribute("inert"));
  assert.ok(container.querySelector("nav.naptap-nav")?.hasAttribute("inert"));
  const tab = (shiftKey: boolean) =>
    new window.KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
  const buttons = [...sheet.querySelectorAll("button")] as HTMLElement[];
  const first = buttons[0];
  const last = buttons[buttons.length - 1];
  assert.equal(document.activeElement, first);
  const back = tab(true);
  await act(async () => {
    first.dispatchEvent(back);
  });
  assert.ok(back.defaultPrevented);
  assert.equal(document.activeElement, last);
  const forward = tab(false);
  await act(async () => {
    last.dispatchEvent(forward);
  });
  assert.ok(forward.defaultPrevented);
  assert.equal(document.activeElement, first);
  // A Tab in the middle is left to the browser.
  const middle = tab(false);
  await act(async () => {
    buttons[1].focus();
    buttons[1].dispatchEvent(middle);
  });
  assert.equal(middle.defaultPrevented, false);
  // Focus that slipped out of the sheet (a tap on the page) comes back in on the next Tab.
  await act(async () => {
    (document.activeElement as HTMLElement).blur();
  });
  const stray = tab(false);
  await act(async () => {
    document.body.dispatchEvent(stray);
  });
  assert.ok(stray.defaultPrevented);
  assert.equal(document.activeElement, first);
  await act(async () => {
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
  });
  assert.equal(container.querySelectorAll("[inert]").length, 0);
  assert.equal(document.activeElement, fab);
  await act(async () => {
    root.unmount();
  });
});

test("a role=alert notice beside the page stays live while the + sheet is open", async () => {
  const { container, root } = await renderSky(emptyState());
  const nav = container.querySelector("nav.naptap-nav") as HTMLElement;
  const notice = document.createElement("p");
  notice.setAttribute("role", "alert");
  nav.parentElement?.prepend(notice);
  await act(async () => {
    (container.querySelector("button.naptap-fab") as HTMLElement).click();
  });
  assert.equal(notice.hasAttribute("inert"), false);
  assert.ok(nav.hasAttribute("inert"));
  await act(async () => {
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
  });
  assert.equal(container.querySelectorAll("[inert]").length, 0);
  await act(async () => {
    root.unmount();
  });
});

test("another day's journal has no live banner, and the strip steps back to today", async () => {
  const entries = [
    sleepEntry("sleep-27", new Date(2026, 8, 27, 20, 0, 0), new Date(2026, 8, 27, 21, 0, 0)),
    sleepEntry("sleep-open", new Date(2026, 8, 28, 14, 0, 0), null),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  assert.ok(container.querySelector(".naptap-live"));
  const weekButtons = () => [
    ...container.querySelectorAll('[role="group"][aria-label="Dia"] button'),
  ];
  await act(async () => {
    (weekButtons()[5] as HTMLElement).click();
  });
  assert.ok(container.querySelector(".naptap-live") === null);
  // Today is still the last day of the strip.
  assert.equal(weekButtons().length, 7);
  await act(async () => {
    (weekButtons()[6] as HTMLElement).click();
  });
  assert.ok(container.querySelector(".naptap-live"));
  await act(async () => {
    root.unmount();
  });
});

test("leaving Dia and coming back opens on today, not the day that was being read", async () => {
  const entries = [
    sleepEntry("sleep-27", new Date(2026, 8, 27, 20, 0, 0), new Date(2026, 8, 27, 21, 0, 0)),
    sleepEntry("sleep-28", new Date(2026, 8, 28, 10, 0, 0), new Date(2026, 8, 28, 11, 0, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  const tab = (name: string) =>
    [...container.querySelectorAll("nav button")].find(
      (button) => button.textContent?.trim() === name,
    ) as HTMLElement;
  const weekButtons = () => [
    ...container.querySelectorAll('[role="group"][aria-label="Dia"] button'),
  ];
  await act(async () => {
    (weekButtons()[5] as HTMLElement).click();
  });
  assert.ok(container.querySelector('[data-entry-id="sleep-27"]'));
  await act(async () => {
    tab("Hoje").click();
  });
  await act(async () => {
    tab("Dia").click();
  });
  assert.ok(container.querySelector('[data-entry-id="sleep-28"]'));
  assert.ok(container.querySelector('[data-entry-id="sleep-27"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("event pins have an accessible name with the time and what happened", async () => {
  const entries: LogEntry[] = [
    {
      id: "med-1",
      kind: "medicine",
      name: "Vitamina D",
      amount: 5,
      unit: "drops",
      at: new Date(2026, 8, 28, 9, 30, 0).toISOString(),
      note: "",
    },
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  const pin = container.querySelector('[data-entry-id="med-1"]');
  assert.ok(pin);
  assert.equal(pin.getAttribute("aria-label"), "09:30 Vitamina D");
  await act(async () => {
    root.unmount();
  });
});

test("a feed is drawn in the sleep column as long as it lasted; an instant stays on the right", async () => {
  const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0).toISOString();
  const entries: LogEntry[] = [
    {
      id: "feed-1",
      kind: "breast",
      startedAt: at(10, 0),
      endedAt: at(10, 30),
      runs: [{ side: "left", startedAt: at(10, 0), endedAt: at(10, 30) }],
      note: "",
    },
    {
      id: "diaper-1",
      kind: "diaper",
      condition: "wet",
      at: at(11, 0),
      note: "",
    },
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  const feed = container.querySelector<HTMLElement>('[data-entry-id="feed-1"]');
  assert.ok(feed);
  assert.ok(feed.classList.contains("naptap-span"));
  assert.equal(feed.querySelector(".naptap-span-duration")?.textContent, "30min");
  assert.equal(feed.querySelector(".naptap-span-name")?.textContent, "E");
  assert.match(feed.getAttribute("aria-label") ?? "", /^Amamentação · E, /);
  assert.match(feed.getAttribute("aria-label") ?? "", /10:00 – 10:30, 30min$/);
  // 30 minutes at 44px an hour.
  assert.equal(feed.style.height, "22px");
  assert.ok(container.querySelector('.naptap-instant[data-entry-id="feed-1"]') === null);
  assert.ok(container.querySelector('.naptap-instant[data-entry-id="diaper-1"]'));
  await act(async () => {
    root.unmount();
  });
});

test("a span's tap ring never covers a neighbouring span or a sleep block", () => {
  const row = (id: string, minute: number, endMinute: number): JournalEventRow => ({
    id,
    kind: "breast",
    minute,
    atMs: minute * 60_000,
    endMinute,
    endMs: endMinute * 60_000,
  });
  // Two 10-minute feeds at 10:00 and 10:12: each 18px tall with 13px of reach, 8.8px apart.
  const [first, second] = placeSpans([row("a", 600, 610), row("b", 612, 622)]);
  assert.ok(first.up > 0 && second.down > 0);
  assert.ok(first.top + first.height + first.down <= second.top - second.up + 1e-9);
  // A feed inside a nap reaches no further than itself; one just after the nap stops at its edge.
  const sleepTop = first.top - 10;
  const [inside] = placeSpans([row("a", 600, 610)], [{ top: sleepTop, bottom: sleepTop + 40 }]);
  assert.equal(inside.up, 0);
  assert.equal(inside.down, 0);
  const [after] = placeSpans([row("a", 600, 610)], [{ top: 0, bottom: first.top - 4 }]);
  assert.equal(after.up, 4);
});

test("a feed past midnight counts only its part inside the day, as its clocks do", async () => {
  const entries: LogEntry[] = [
    {
      id: "late-feed",
      kind: "breast",
      startedAt: new Date(2026, 8, 27, 23, 0).toISOString(),
      endedAt: new Date(2026, 8, 28, 2, 0).toISOString(),
      runs: [
        {
          side: "left",
          startedAt: new Date(2026, 8, 27, 23, 0).toISOString(),
          endedAt: new Date(2026, 8, 28, 2, 0).toISOString(),
        },
      ],
      note: "",
    },
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  const back = [...container.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    /27/.test(button.textContent ?? ""),
  );
  assert.ok(back, "the strip shows the day before");
  await act(async () => {
    back.click();
  });
  const feed = container.querySelector<HTMLElement>('[data-entry-id="late-feed"]');
  assert.ok(feed);
  assert.match(feed.getAttribute("aria-label") ?? "", /23:00 – 00:00, 1h$/);
  await act(async () => {
    root.unmount();
  });
});

// Each step of Rotina do dia as a parent reads it: hour, name, length and the time awake after it.
function routineSteps(container: HTMLElement): string[] {
  return [...container.querySelectorAll(".naptap-day-routine li")].map((step) =>
    [...step.querySelectorAll(".naptap-day-routine-step > :is(b, span:not(.sr-only, .naptap-day-routine-glyph)), .naptap-day-routine-awake > [aria-hidden]")]
      .map((part) => part.textContent)
      .join(" "),
  );
}

const pressDay = (container: HTMLElement, name: string) =>
  act(async () => {
    const day = container.querySelector<HTMLElement>(`.naptap-journal-week [aria-label="${name}"]`);
    assert.ok(day);
    day.click();
  });

const twoDays: LogEntry[] = [
  sleepEntry("nap-27", new Date(2026, 8, 27, 13, 0), new Date(2026, 8, 27, 14, 0), "nap"),
  sleepEntry("night-27", new Date(2026, 8, 27, 21, 0), new Date(2026, 8, 28, 6, 0), "night"),
  sleepEntry("nap-28", new Date(2026, 8, 28, 10, 0), new Date(2026, 8, 28, 11, 0), "nap"),
];

test("Dia says how the day shown went: today up to now, another day to its night", async () => {
  const { container, root } = await renderSky({ ...emptyState(), entries: twoDays });
  assert.deepEqual(routineSteps(container), ["06:00 Despertar 4h", "10:00 1.ª soneca 1h 4h", "15:00 Agora"]);
  await pressDay(container, "domingo, 27 de setembro");
  assert.deepEqual(routineSteps(container), ["13:00 1.ª soneca 1h 7h", "21:00 Noite 9h"]);
  await pressDay(container, "sexta-feira, 25 de setembro");
  assert.ok(container.querySelector(".naptap-day-routine") === null);
  await act(async () => {
    root.unmount();
  });
});

test("a step of the day's routine opens its entry, and Agora opens nothing", async () => {
  const { container, root } = await renderSky({ ...emptyState(), entries: twoDays });
  const steps = [...container.querySelectorAll<HTMLElement>(".naptap-day-routine li")];
  assert.deepEqual(steps.map((step) => step.querySelector("button") !== null), [true, true, false]);
  await act(async () => {
    steps[0].querySelector("button")?.click();
  });
  // The wake-up is the end of last night's sleep.
  assert.match(container.querySelector(".naptap-edit")?.textContent ?? "", /21:00[^]*06:00/);
  await act(async () => {
    root.unmount();
  });
});

test("nowScrollTop places now about one third up from the visible bottom", () => {
  const hourPx = 44;
  const canvasTop = 14;
  const nowY = 17 * hourPx + (40 / 60) * hourPx + canvasTop;
  const clientHeight = 578;
  const scrollHeight = 2000;
  const scrollTop = nowScrollTop(nowY, clientHeight, scrollHeight, 0);
  const nowOnScreen = nowY - scrollTop;
  assert.ok(Math.abs(nowOnScreen - (2 / 3) * clientHeight) < 0.01);
  assert.equal(nowScrollTop(10, clientHeight, scrollHeight, 0), 0);
});

test("the live card counts seconds, like the old list", async () => {
  const entries: LogEntry[] = [
    sleepEntry("sleep-open", new Date(2026, 8, 28, 14, 59, 30), null),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  assert.match(container.querySelector(".naptap-live-copy b")?.textContent ?? "", /· 30 s$/);
  await act(async () => {
    root.unmount();
  });
});

test("a feed over an open sleep keeps a wake banner that ends the sleep", async () => {
  const entries: LogEntry[] = [
    sleepEntry("sleep-open", new Date(2026, 8, 28, 13, 0, 0), null),
    {
      id: "feed-open",
      kind: "breast",
      startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(),
      endedAt: null,
      runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(), endedAt: null }],
      note: "",
    },
  ];
  const { container, root, getStore } = await renderSky({ ...emptyState(), entries });
  assert.equal(container.querySelectorAll(".naptap-live").length, 2);
  const wake = container.querySelector(".naptap-live.naptap-kind-sleep .naptap-live-stop");
  assert.ok(wake);
  await act(async () => {
    (wake as HTMLElement).click();
  });
  const slept = getStore().entries.find((entry) => entry.id === "sleep-open");
  assert.ok(slept && slept.kind === "sleep" && slept.endedAt !== null);
  assert.ok(container.querySelector(".naptap-edit") === null);
  const feed = getStore().entries.find((entry) => entry.id === "feed-open");
  assert.ok(feed && feed.kind === "breast" && feed.endedAt === null);
  await act(async () => {
    root.unmount();
  });
});

test("a tap on a live card opens its entry and leaves the timer running", async () => {
  const entries: LogEntry[] = [
    sleepEntry("sleep-open", new Date(2026, 8, 28, 13, 0, 0), null),
    {
      id: "feed-open",
      kind: "breast",
      startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(),
      endedAt: null,
      runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(), endedAt: null }],
      note: "",
    },
  ];
  for (const [kind, title] of [["sleep", "Sono"], ["breast", "Amamentação"]]) {
    const { container, root, getStore } = await renderSky({ ...emptyState(), entries });
    await act(async () => {
      container.querySelector<HTMLElement>(`.naptap-live.naptap-kind-${kind} .naptap-live-open`)?.click();
    });
    assert.match(container.querySelector(".naptap-edit")?.textContent ?? "", new RegExp(title));
    assert.deepEqual(getStore().entries, entries);
    await act(async () => {
      root.unmount();
    });
  }
});

test("a double tap on Terminar leaves the sleep that slides up under it alone", async () => {
  const entries: LogEntry[] = [
    sleepEntry("sleep-open", new Date(2026, 8, 28, 13, 0, 0), null),
    {
      id: "feed-open",
      kind: "breast",
      startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(),
      endedAt: null,
      runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(), endedAt: null }],
      note: "",
    },
  ];
  vi.useFakeTimers({ toFake: ["Date"], now: nowMs });
  const { container, root, getStore } = await renderSky({ ...emptyState(), entries });
  const tapFirstCard = (part: "open" | "stop") =>
    act(async () => {
      container.querySelector<HTMLElement>(`.naptap-live .naptap-live-${part}`)?.click();
    });
  const running = () => getStore().entries.filter((entry) => "endedAt" in entry && entry.endedAt === null).map((entry) => entry.id);
  await tapFirstCard("stop");
  assert.deepEqual(running(), ["sleep-open"]);
  vi.setSystemTime(nowMs + 120);
  // Terminar is wider than Acordou, so the bounce can land on either part of the card.
  await tapFirstCard("open");
  assert.ok(container.querySelector(".naptap-edit") === null);
  await tapFirstCard("stop");
  assert.deepEqual(running(), ["sleep-open"]);
  vi.setSystemTime(nowMs + 800);
  await tapFirstCard("stop");
  assert.deepEqual(running(), []);
  await act(async () => {
    root.unmount();
  });
});

test("Acordou on the lower card does not hold up a quick Terminar on the one above", async () => {
  const entries: LogEntry[] = [
    sleepEntry("sleep-open", new Date(2026, 8, 28, 13, 0, 0), null),
    {
      id: "feed-open",
      kind: "breast",
      startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(),
      endedAt: null,
      runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(), endedAt: null }],
      note: "",
    },
  ];
  vi.useFakeTimers({ toFake: ["Date"], now: nowMs });
  const { container, root, getStore } = await renderSky({ ...emptyState(), entries });
  const stop = (kind: string) =>
    act(async () => {
      container.querySelector<HTMLElement>(`.naptap-live.naptap-kind-${kind} .naptap-live-stop`)?.click();
    });
  await stop("sleep");
  vi.setSystemTime(nowMs + 300);
  await stop("breast");
  assert.ok(getStore().entries.every((entry) => !("endedAt" in entry) || entry.endedAt !== null));
  await act(async () => {
    root.unmount();
  });
});

test("a feed over a paused sleep leaves the pause out of the sleep card", async () => {
  const sleep = sleepEntry("sleep-open", new Date(2026, 8, 28, 13, 0, 0), null);
  assert.ok(sleep.kind === "sleep");
  const entries: LogEntry[] = [
    { ...sleep, pausedMs: 30 * 60_000 },
    {
      id: "feed-open",
      kind: "breast",
      startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(),
      endedAt: null,
      runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 14, 30, 0).toISOString(), endedAt: null }],
      note: "",
    },
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  // Asleep 13:00 to 15:00, less the 30 minute pause. The wall clock would say 2h.
  const card = container.querySelector(".naptap-live.naptap-kind-sleep .naptap-live-copy b");
  assert.equal(card?.textContent, "A dormir · 1h 30min");
  await act(async () => {
    root.unmount();
  });
});

test("a sleep block draws what its height allows and always names all of it", async () => {
  const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0);
  const entries = [
    sleepEntry("long", at(1, 0), at(4, 25)),
    sleepEntry("short-night", at(5, 0), at(5, 26)),
    sleepEntry("mid", at(8, 0), at(9, 12)),
    sleepEntry("short", at(10, 0), at(10, 26)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries });
  const block = (id: string) => {
    const found = container.querySelector<HTMLElement>(`[data-entry-id="${id}"]`);
    assert.ok(found, id);
    return found;
  };

  // 3h 25min is tall: the name and the duration take a line each, the times a third.
  const long = block("long");
  assert.equal(long.querySelector(".naptap-sleep-name")?.textContent, "Sono");
  assert.equal(long.querySelector(".naptap-sleep-tag")?.textContent, "Noite");
  assert.equal(long.querySelector(".naptap-sleep-duration")?.textContent, "3h 25min");
  assert.equal(long.querySelector(":scope > span")?.textContent, "01:00 – 04:25");
  assert.equal(long.getAttribute("aria-label"), "Sono, Noite, 01:00 – 04:25, 3h 25min");

  // 1h 12min has two lines of room: the times leave the block but stay in its name.
  const mid = block("mid");
  assert.equal(mid.querySelector(".naptap-sleep-name")?.textContent, "Soneca");
  assert.equal(mid.querySelector(".naptap-sleep-duration")?.textContent, "1h 12min");
  assert.ok(mid.querySelector(":scope > span") === null);
  assert.equal(mid.getAttribute("aria-label"), "Soneca, 08:00 – 09:12, 1h 12min");

  // 26min is one line: name · duration, the name giving way first.
  const short = block("short");
  assert.ok(short.classList.contains("is-short"));
  assert.equal(short.querySelector(".naptap-sleep-name")?.textContent, "Soneca");
  assert.equal(short.querySelector(".naptap-sleep-duration")?.textContent, "26min");
  assert.equal(short.querySelector('b > [aria-hidden="true"]')?.textContent, "·");
  assert.equal(short.getAttribute("aria-label"), "Soneca, 10:00 – 10:26, 26min");

  // No room for the tag, so the name itself says the night.
  const shortNight = block("short-night");
  assert.equal(shortNight.querySelector(".naptap-sleep-name")?.textContent, "Noite");
  assert.ok(shortNight.querySelector(".naptap-sleep-tag") === null);
  assert.equal(shortNight.getAttribute("aria-label"), "Sono, Noite, 05:00 – 05:26, 26min");

  const name = getComputedStyle(short.querySelector(".naptap-sleep-name") as Element);
  assert.equal(name.textOverflow, "ellipsis");
  assert.equal(name.overflow, "hidden");
  assert.equal(name.whiteSpace, "nowrap");
  const duration = getComputedStyle(short.querySelector(".naptap-sleep-duration") as Element);
  assert.equal(duration.whiteSpace, "nowrap");
  await act(async () => {
    root.unmount();
  });
});

test("a timer or sleep begun seconds ago is in the journal at once, not at the next minute", async () => {
  const at = new Date(2026, 8, 28, 15, 0, 30).getTime();
  const entries: LogEntry[] = [
    {
      id: "bath-open",
      kind: "custom",
      mode: "timer",
      typeId: "bath",
      startedAt: new Date(2026, 8, 28, 15, 0, 10).toISOString(),
      endedAt: null,
      note: "",
    },
    sleepEntry("sleep-open", new Date(2026, 8, 28, 15, 0, 20), null),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries }, at);
  assert.ok(container.querySelector('.naptap-span.is-open[data-entry-id="bath-open"]'));
  assert.ok(container.querySelector('.naptap-sleep.is-open[data-entry-id="sleep-open"]'));
  await act(async () => {
    root.unmount();
  });
});

test("on the 25-hour day a sleep is drawn and named at its clock time", async () => {
  const at = new Date(2026, 9, 25, 23, 55).getTime();
  const entries: LogEntry[] = [
    sleepEntry("nap", new Date(2026, 9, 25, 22, 0), new Date(2026, 9, 25, 23, 0)),
  ];
  const { container, root } = await renderSky({ ...emptyState(), entries }, at);
  const label = container.querySelector('.naptap-sleep[data-entry-id="nap"]')?.getAttribute("aria-label");
  assert.match(label ?? "", /22:00 – 23:00/);
  await act(async () => {
    root.unmount();
  });
});

test("a sleep inside the repeated hour is named with its real length", async () => {
  // 160 to 190 minutes after midnight on 2026-10-25: 01:40 to 02:10 in Europe/Lisbon, where the
  // clocks go back at 02:00 and 01:00 to 01:59 comes twice. Thirty minutes either way.
  const midnight = new Date(2026, 9, 25).getTime();
  const start = new Date(midnight + 160 * 60_000);
  const end = new Date(midnight + 190 * 60_000);
  const at = new Date(2026, 9, 25, 23, 55).getTime();
  const { container, root } = await renderSky(
    { ...emptyState(), entries: [sleepEntry("nap", start, end)] },
    at,
  );
  const clock = (date: Date) =>
    `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  const label = container.querySelector('.naptap-sleep[data-entry-id="nap"]')?.getAttribute("aria-label");
  assert.match(label ?? "", new RegExp(`${clock(start)} – ${clock(end)}, 30min$`));
  await act(async () => {
    root.unmount();
  });
});
