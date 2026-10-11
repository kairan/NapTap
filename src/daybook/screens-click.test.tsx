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
import { act, useRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BreastScreen } from "@/daybook/breast-screen";
import { CustomEventScreen } from "@/daybook/custom-event-screen";
import { EventTypeScreen } from "@/daybook/event-type-screen";
import { HomeScreen } from "@/daybook/home-screen";
import { sampleState } from "@/daybook/sample.ts";
import { InstantScreen } from "@/daybook/instant-screen";
import {
  activeSide,
  addEventType,
  createCustomEntry,
  createInstant,
  openBreast,
  openSleep,
  pauseBreast,
  startCustomTimer,
  startSide,
  startSleep,
  stopSleep,
} from "@/daybook/log.ts";
import { DaybookShell } from "@/daybook/shell";
import { emptyState } from "@/daybook/storage.ts";
import { SleepScreen } from "@/daybook/sleep-screen";
import { TimelineScreen } from "@/daybook/timeline-screen";
import {
  DaybookTestProvider,
  type DaybookApi,
} from "@/daybook/store.tsx";
import type { ActivityKind, DaybookState } from "@/daybook/types.ts";

const loggerChrome = document.createElement("style");
loggerChrome.textContent = readFileSync(
  path.join(process.cwd(), "src/daybook/daybook.css"),
  "utf8",
);
document.head.appendChild(loggerChrome);

const mondayMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

function makeApi(initial: DaybookState): {
  api: DaybookApi;
  getStore: () => DaybookState;
} {
  let store = initial;
  let commitCalls = 0;
  const api: DaybookApi = {
    now: mondayMs,
    ready: true,
    recovered: false,
    saveError: false,
    showLegacyHint: false,
    dismissLegacyHint: () => undefined,
    get store() {
      return store;
    },
    commit(recipe) {
      commitCalls += 1;
      store = recipe(store);
      return true;
    },
  };
  return {
    api,
    getStore: () => store,
    get commitCalls() {
      return commitCalls;
    },
  } as {
    api: DaybookApi;
    getStore: () => DaybookState;
    commitCalls: number;
  };
}

async function renderInteractive(
  ui: ReactNode,
  api: DaybookApi,
): Promise<{ container: HTMLDivElement; root: Root }> {
  const container = document.createElement("div");
  container.style.width = "390px";
  container.style.height = "844px";
  container.style.position = "relative";
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <DaybookTestProvider value={api}>{ui}</DaybookTestProvider>,
    );
  });
  return { container, root };
}

function reactProps(
  node: object,
): Record<string, { onChange?: (event: { target: { value: string } }) => void }> {
  return node as unknown as Record<
    string,
    { onChange?: (event: { target: { value: string } }) => void }
  >;
}

function inputValue(node: Element): string {
  return "value" in node && typeof (node as { value: unknown }).value === "string"
    ? (node as { value: string }).value
    : "";
}

function ReactiveSleep({ initial }: { initial: DaybookState }) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  const api: DaybookApi = {
    now: mondayMs,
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
      <SleepScreen onClose={() => undefined} />
    </DaybookTestProvider>
  );
}

async function setControl(node: Element, value: string) {
  const propsKey = Object.keys(node).find((key) => key.startsWith("__reactProps"));
  assert.ok(propsKey);
  await act(async () => {
    reactProps(node)[propsKey].onChange?.({ target: { value } });
  });
}

async function setField(container: ParentNode, field: string, value: string) {
  const node = container.querySelector(`[data-field="${field}"]`);
  assert.ok(node, field);
  await setControl(node, value);
}

async function clickFirst(container: ParentNode, selector: string) {
  const target = container.querySelector(selector);
  assert.ok(target, `missing selector: ${selector}`);
  await act(async () => {
    (target as HTMLElement).click();
  });
}

async function assertFailedRemoveKeepsDialog(container: ParentNode) {
  await clickFirst(container, '[data-action="delete-remove"]');
  assert.ok(container.querySelector('[data-action="delete-confirm"]'));
}

// Happy-dom applies stylesheets but has no layout engine (rects stay 0×0, so
// elementFromPoint cannot run). Playwright exists only for design/explore/shoot.sh,
// not the Vitest suite. Pin computed stacking from daybook.css instead: a
// full-viewport fixed dimmer, or a header z-index at or below the confirm,
// fails this check. If layout appears later, elementFromPoint also runs.
function assertBackIsHitTarget(container: ParentNode) {
  const header = container.querySelector('[data-logger-chrome="header"]');
  const confirm = container.querySelector('[data-logger-chrome="confirm"]');
  const back = container.querySelector('[aria-label="Back"]');
  assert.ok(header instanceof HTMLElement, "missing logger header");
  assert.ok(confirm instanceof HTMLElement, "missing logger confirm");
  assert.ok(back instanceof HTMLElement, "missing Back");
  assert.equal(header.contains(confirm), false);
  assert.equal(confirm.contains(back), false);
  assert.match(header.className, /daybook-logger-header/);
  assert.match(confirm.className, /daybook-logger-confirm/);
  assert.doesNotMatch(confirm.className, /\bfixed\b/);
  const headerStyle = window.getComputedStyle(header);
  const confirmStyle = window.getComputedStyle(confirm);
  assert.equal(confirmStyle.position, "absolute");
  assert.ok(
    Number(headerStyle.zIndex) > Number(confirmStyle.zIndex),
    `header z-index ${headerStyle.zIndex} must beat confirm ${confirmStyle.zIndex}`,
  );
  const rect = back.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    const hit = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    assert.ok(hit, "elementFromPoint missed Back");
    assert.equal(
      hit.closest('[aria-label="Back"]'),
      back,
      `Back covered by ${hit.outerHTML.slice(0, 160)}`,
    );
  }
}

async function assertBackClearsConfirmThenAsksDiscard(
  container: ParentNode,
  getClosed: () => boolean,
) {
  assertBackIsHitTarget(container);
  await clickFirst(container, '[aria-label="Back"]');
  assert.equal(container.querySelector('[data-action="delete-confirm"]'), null);
  assert.equal(container.querySelector('[data-action="discard-leave"]'), null);
  assert.equal(getClosed(), false);
  await clickFirst(container, '[aria-label="Back"]');
  assert.ok(container.querySelector('[data-action="discard-leave"]'));
  assert.equal(getClosed(), false);
}

async function assertBackDismissesOpenDiscard(
  container: ParentNode,
  getClosed: () => boolean,
) {
  assert.ok(container.querySelector('[data-action="discard-leave"]'));
  assertBackIsHitTarget(container);
  await clickFirst(container, '[aria-label="Back"]');
  assert.equal(container.querySelector('[data-action="discard-leave"]'), null);
  assert.equal(container.querySelector('[data-action="delete-confirm"]'), null);
  assert.equal(getClosed(), false);
  await clickFirst(container, '[aria-label="Back"]');
  assert.ok(container.querySelector('[data-action="discard-leave"]'));
  assert.equal(getClosed(), false);
}

test("sleep back closes without committing and leaves the open sleep in the store", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const harness = makeApi(startSleep(emptyState(), start));
  let closed = false;
  let commits = 0;
  const api: DaybookApi = {
    ...harness.api,
    commit(recipe) {
      commits += 1;
      return harness.api.commit(recipe);
    },
  };
  const { container, root } = await renderInteractive(
    <SleepScreen onClose={() => {
      closed = true;
    }} />,
    api,
  );
  await clickFirst(container, "header button");
  assert.equal(closed, true);
  assert.equal(commits, 0);
  assert.ok(openSleep(harness.getStore()));
  await act(async () => {
    root.unmount();
  });
});

test("sleep back with edited notes asks to discard or save", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const harness = makeApi(startSleep(emptyState(), start));
  let closed = false;
  const { container, root } = await renderInteractive(
    <SleepScreen
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const notes = container.querySelector("textarea");
  assert.ok(notes);
  const propsKey = Object.keys(notes).find((key) => key.startsWith("__reactProps"));
  assert.ok(propsKey);
  const props = reactProps(notes)[propsKey];
  await act(async () => {
    props.onChange?.({ target: { value: "Teste" } });
  });
  await clickFirst(container, "header button");
  assert.equal(closed, false);
  assert.match(container.textContent ?? "", /Alterações por guardar/);
  assert.match(container.textContent ?? "", /Descartar/);
  assert.match(container.textContent ?? "", /Guardar/);
  assert.equal(container.querySelector('[data-action="discard-cancel"]'), null);
  await clickFirst(container, '[data-action="discard-save"]');
  assert.equal(closed, true);
  assert.equal(openSleep(harness.getStore())?.note, "Teste");
  await act(async () => {
    root.unmount();
  });
});

test("sleep discard leaves edits unsaved", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const harness = makeApi(startSleep(emptyState(), start));
  let closed = false;
  const { container, root } = await renderInteractive(
    <SleepScreen
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const notes = container.querySelector("textarea");
  assert.ok(notes);
  const propsKey = Object.keys(notes).find((key) => key.startsWith("__reactProps"));
  assert.ok(propsKey);
  const props = reactProps(notes)[propsKey];
  await act(async () => {
    props.onChange?.({ target: { value: "Teste" } });
  });
  await clickFirst(container, "header button");
  await clickFirst(container, '[data-action="discard-leave"]');
  assert.equal(closed, true);
  assert.equal(openSleep(harness.getStore())?.note, "");
  await act(async () => {
    root.unmount();
  });
});

test("sleep trash commits a delete recipe and closes", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const initial = startSleep(emptyState(), start);
  const sleepId = openSleep(initial)!.id;
  const harness = makeApi(initial);
  let closed = false;
  let recipeRemovedSleep = false;
  const api: DaybookApi = {
    ...harness.api,
    commit(recipe) {
      const next = recipe(harness.getStore());
      recipeRemovedSleep = next.entries.every((entry) => entry.id !== sleepId);
      harness.api.commit(() => next);
      return true;
    },
  };
  const { container, root } = await renderInteractive(
    <SleepScreen onClose={() => {
      closed = true;
    }} />,
    api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  await clickFirst(container, '[data-action="delete-remove"]');
  assert.equal(closed, true);
  assert.equal(recipeRemovedSleep, true);
  assert.equal(harness.getStore().entries.length, 0);
  await act(async () => {
    root.unmount();
  });
});

test("sleep trash stays on the card when commit fails", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const harness = makeApi(startSleep(emptyState(), start));
  let closed = false;
  const api: DaybookApi = {
    ...harness.api,
    commit() {
      return false;
    },
  };
  const { container, root } = await renderInteractive(
    <SleepScreen onClose={() => {
      closed = true;
    }} />,
    api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  await assertFailedRemoveKeepsDialog(container);
  assert.equal(closed, false);
  assert.ok(openSleep(harness.getStore()));
  await act(async () => {
    root.unmount();
  });
});

test("breast trash stays on the card when commit fails", async () => {
  const start = new Date(2026, 8, 28, 11, 0, 0);
  const harness = makeApi(startSide(emptyState(), "left", start));
  let closed = false;
  const api: DaybookApi = {
    ...harness.api,
    commit() {
      return false;
    },
  };
  const { container, root } = await renderInteractive(
    <BreastScreen onClose={() => {
      closed = true;
    }} />,
    api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  await assertFailedRemoveKeepsDialog(container);
  assert.equal(closed, false);
  assert.ok(openBreast(harness.getStore()));
  await act(async () => {
    root.unmount();
  });
});

test("running sleep has no inert control and stays open", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const harness = makeApi(startSleep(emptyState(), start));
  let closed = false;
  let commits = 0;
  const api: DaybookApi = {
    ...harness.api,
    commit(recipe) {
      commits += 1;
      return harness.api.commit(recipe);
    },
  };
  const { container, root } = await renderInteractive(
    <SleepScreen onClose={() => {
      closed = true;
    }} />,
    api,
  );
  assert.equal(container.querySelector('button[data-inert="true"]'), null);
  assert.equal(closed, false);
  assert.equal(commits, 0);
  assert.ok(openSleep(harness.getStore()));
  await act(async () => {
    root.unmount();
  });
});

test("instant trash closes without committing", async () => {
  const harness = makeApi(emptyState());
  let closed = false;
  let commits = 0;
  const api: DaybookApi = {
    ...harness.api,
    commit(recipe) {
      commits += 1;
      return harness.api.commit(recipe);
    },
  };
  const { container, root } = await renderInteractive(
    <InstantScreen kind="medicine" onClose={() => {
      closed = true;
    }} />,
    api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  assert.equal(closed, true);
  assert.equal(commits, 0);
  assert.equal(harness.getStore().entries.length, 0);
  await act(async () => {
    root.unmount();
  });
});

test("instant trash stays on the card when commit fails", async () => {
  const at = new Date(2026, 8, 28, 13, 53, 0);
  const store = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    at,
  );
  const entryId = store.entries[0]!.id;
  const harness = makeApi(store);
  let closed = false;
  const api: DaybookApi = {
    ...harness.api,
    commit() {
      return false;
    },
  };
  const { container, root } = await renderInteractive(
    <InstantScreen
      kind="medicine"
      entryId={entryId}
      onClose={() => {
        closed = true;
      }}
    />,
    api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  await assertFailedRemoveKeepsDialog(container);
  assert.equal(closed, false);
  assert.equal(harness.getStore().entries[0]?.id, entryId);
  await act(async () => {
    root.unmount();
  });
});

test("home stop icon on an open breast row calls onStopBreast", async () => {
  const breastStart = new Date(2026, 8, 28, 11, 59, 16);
  const store = startSide(emptyState(), "left", breastStart);
  let stoppedId = "";
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={(id) => {
        stoppedId = id;
      }}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    makeApi(store).api,
  );
  const stop = container.querySelector(
    '[data-action="stop-timer"][data-kind="breast"]',
  );
  assert.ok(stop);
  await act(async () => {
    (stop as HTMLElement).click();
  });
  assert.equal(stoppedId, store.entries[0]?.id);
  await act(async () => {
    root.unmount();
  });
});

test("home stop icon on an open sleep row calls onStopSleep", async () => {
  const sleepStart = new Date(2026, 8, 28, 11, 59, 16);
  const store = startSleep(emptyState(), sleepStart);
  const sleep = openSleep(store);
  assert.ok(sleep);
  let stoppedId = "";
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={(id) => {
        stoppedId = id;
      }}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    makeApi(store).api,
  );
  const stop = container.querySelector(
    '[data-action="stop-timer"][data-kind="sleep"]',
  );
  assert.ok(stop);
  await act(async () => {
    (stop as HTMLElement).click();
  });
  assert.equal(stoppedId, sleep.id);
  await act(async () => {
    root.unmount();
  });
});

test("completed home row opens that entry", async () => {
  const started = new Date(2026, 8, 28, 17, 46, 0);
  const stopped = new Date(2026, 8, 28, 17, 46, 47);
  let store = startSleep(emptyState(), started);
  const sleep = openSleep(store);
  assert.ok(sleep);
  store = stopSleep(store, sleep.id, stopped);
  const edited: string[] = [];
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={(id) => {
        edited.push(id);
      }}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    makeApi(store).api,
  );
  const row = container.querySelector('[data-action="edit-entry"]');
  assert.equal(row === null, false);
  await act(async () => {
    (row as HTMLElement).click();
  });
  assert.deepEqual(edited, [sleep.id]);
  await act(async () => {
    root.unmount();
  });
});

test("tapping a completed sleep on home opens the sleep card", async () => {
  const started = new Date(2026, 8, 28, 17, 46, 0);
  const stopped = new Date(2026, 8, 28, 17, 46, 47);
  let store = startSleep(emptyState(), started);
  const sleep = openSleep(store);
  assert.ok(sleep);
  store = stopSleep(store, sleep.id, stopped);
  const { container, root } = await renderInteractive(
    <DaybookShell />,
    makeApi(store).api,
  );
  const row = container.querySelector('[data-action="edit-entry"]');
  assert.equal(row === null, false);
  await act(async () => {
    (row as HTMLElement).click();
  });
  assert.match(container.textContent ?? "", /A dormir/);
  assert.match(container.textContent ?? "", /Guardar/);
  await act(async () => {
    root.unmount();
  });
});

test("tapping Vitamina D on home opens the medicine card", async () => {
  const at = new Date(2026, 8, 28, 13, 54, 0);
  const store = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    at,
  );
  const { container, root } = await renderInteractive(
    <DaybookShell />,
    makeApi(store).api,
  );
  const row = container.querySelector('[data-action="edit-entry"]');
  assert.equal(row === null, false);
  await act(async () => {
    (row as HTMLElement).click();
  });
  assert.match(container.textContent ?? "", /Medicamentos/);
  const name = [...container.querySelectorAll("input")].find(
    (input) => inputValue(input) === "Vitamina D",
  );
  assert.ok(name);
  await act(async () => {
    root.unmount();
  });
});

test("open sleep row opens that entry", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const store = startSleep(emptyState(), start);
  const sleep = openSleep(store);
  assert.ok(sleep);
  const edited: string[] = [];
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={(id) => {
        edited.push(id);
      }}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    makeApi(store).api,
  );
  const row = container.querySelector('[data-action="edit-entry"]');
  assert.equal(row === null, false);
  await act(async () => {
    (row as HTMLElement).click();
  });
  assert.deepEqual(edited, [sleep.id]);
  await act(async () => {
    root.unmount();
  });
});

test("home summary starts collapsed with header counts and expands the totals", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  assert.equal(container.querySelector('[data-summary="open"]'), null);
  const header = [
    ...container.querySelectorAll('[data-filter-place="header"]'),
  ];
  assert.deepEqual(
    header.map((button) => [
      button.getAttribute("data-kind"),
      button.textContent?.replace(/\s+/g, " ").trim(),
    ]),
    [
      ["sleep", "5"],
      ["breast", "8"],
      ["medicine", "1"],
    ],
  );
  assert.match(container.textContent ?? "", /17:51 - 17:56/);
  await clickFirst(container, '[data-action="toggle-summary"]');
  assert.equal(
    container.querySelector('[data-summary="open"]') === null,
    false,
  );
  assert.match(container.textContent ?? "", /1h 4min/);
  await clickFirst(container, '[data-action="toggle-summary"]');
  assert.equal(container.querySelector('[data-summary="open"]'), null);
  assert.match(container.textContent ?? "", /17:51 - 17:56/);
  await act(async () => {
    root.unmount();
  });
});

async function renderSampleHome() {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  return renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
}

function filterPressed(container: ParentNode, kind: string): boolean {
  const button = container.querySelector(
    `[data-action="filter-kind"][data-kind="${kind}"]`,
  );
  assert.ok(button, `missing filter button: ${kind}`);
  return button.getAttribute("aria-pressed") === "true";
}

function entryListText(container: ParentNode): string {
  return [...container.querySelectorAll('[data-action="edit-entry"]')]
    .map((row) => row.textContent ?? "")
    .join("");
}

test("home summary kind filters narrow the entry list and strip", async () => {
  const { container, root } = await renderSampleHome();
  const rows = () => entryListText(container);

  assert.equal(filterPressed(container, "sleep"), true);
  assert.equal(filterPressed(container, "breast"), true);
  assert.equal(filterPressed(container, "medicine"), true);
  assert.match(rows(), /27 set\., 19:48 - 02:44/);
  assert.match(rows(), /Vitamina D/);
  assert.match(rows(), /17:51 - 17:56/);
  assert.ok(container.querySelector(".daybook-strip-breast"));
  assert.ok(container.querySelector(".daybook-strip-mark-medicine"));

  await clickFirst(container, '[data-action="filter-kind"][data-kind="sleep"]');
  assert.equal(filterPressed(container, "sleep"), true);
  assert.equal(filterPressed(container, "breast"), false);
  assert.equal(filterPressed(container, "medicine"), false);
  assert.match(rows(), /27 set\., 19:48 - 02:44/);
  assert.doesNotMatch(rows(), /Vitamina D/);
  assert.doesNotMatch(rows(), /17:51 - 17:56/);
  assert.equal(container.querySelector(".daybook-strip-breast"), null);
  assert.equal(container.querySelector(".daybook-strip-mark-medicine"), null);

  await clickFirst(container, '[data-action="filter-kind"][data-kind="medicine"]');
  assert.equal(filterPressed(container, "sleep"), true);
  assert.equal(filterPressed(container, "breast"), false);
  assert.equal(filterPressed(container, "medicine"), true);
  assert.match(rows(), /27 set\., 19:48 - 02:44/);
  assert.match(rows(), /Vitamina D/);
  assert.doesNotMatch(rows(), /17:51 - 17:56/);

  await clickFirst(container, '[data-action="filter-kind"][data-kind="sleep"]');
  assert.equal(filterPressed(container, "sleep"), false);
  assert.equal(filterPressed(container, "breast"), false);
  assert.equal(filterPressed(container, "medicine"), true);
  assert.doesNotMatch(rows(), /27 set\., 19:48 - 02:44/);
  assert.match(rows(), /Vitamina D/);

  await clickFirst(container, '[data-action="filter-kind"][data-kind="medicine"]');
  assert.equal(filterPressed(container, "sleep"), true);
  assert.equal(filterPressed(container, "breast"), true);
  assert.equal(filterPressed(container, "medicine"), true);
  assert.match(rows(), /27 set\., 19:48 - 02:44/);
  assert.match(rows(), /Vitamina D/);
  assert.match(rows(), /17:51 - 17:56/);
  assert.ok(container.querySelector(".daybook-strip-breast"));
  assert.ok(container.querySelector(".daybook-strip-mark-medicine"));

  await act(async () => {
    root.unmount();
  });
});

test("home summary filter keeps applying after collapse", async () => {
  const { container, root } = await renderSampleHome();
  await clickFirst(container, '[data-action="filter-kind"][data-kind="sleep"]');
  assert.doesNotMatch(entryListText(container), /Vitamina D/);
  assert.equal(container.querySelector('[data-summary="open"]'), null);
  await clickFirst(container, '[data-action="toggle-summary"]');
  assert.equal(
    container.querySelector('[data-summary="open"]') === null,
    false,
  );
  assert.doesNotMatch(entryListText(container), /Vitamina D/);
  await clickFirst(container, '[data-action="toggle-summary"]');
  assert.equal(container.querySelector('[data-summary="open"]'), null);
  assert.doesNotMatch(entryListText(container), /Vitamina D/);
  assert.match(entryListText(container), /27 set\., 19:48 - 02:44/);
  await act(async () => {
    root.unmount();
  });
});

test("home avatar click calls onAvatar", async () => {
  let avatarClicked = false;
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => {
        avatarClicked = true;
      }}
      onEditBirth={() => undefined}
    />,
    makeApi(emptyState()).api,
  );
  await clickFirst(container, '[data-action="edit-baby"]');
  assert.equal(avatarClicked, true);
  await act(async () => {
    root.unmount();
  });
});

test("Guardar on a finished sleep keeps the end when the field is unchanged", async () => {
  const start = new Date(2026, 8, 28, 17, 14, 0);
  const end = new Date(2026, 8, 28, 17, 14, 47);
  const now = new Date(2026, 8, 28, 18, 0, 0);
  let store = startSleep(emptyState(), start);
  const sleep = openSleep(store);
  assert.ok(sleep);
  store = stopSleep(store, sleep.id, end);
  const harness = makeApi(store);
  let closed = false;
  const api: DaybookApi = {
    ...harness.api,
    now: now.getTime(),
  };
  const { container, root } = await renderInteractive(
    <SleepScreen
      entryId={sleep.id}
      onClose={() => {
        closed = true;
      }}
    />,
    api,
  );
  const endInput = container.querySelector("#sleep-end");
  assert.ok(endInput);
  assert.equal(inputValue(endInput), "2026-09-28T17:14");
  const save = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Guardar",
  );
  assert.ok(save);
  await act(async () => {
    (save as HTMLElement).click();
  });
  assert.equal(closed, true);
  const saved = harness.getStore().entries[0];
  assert.equal(saved.kind, "sleep");
  if (saved.kind === "sleep") {
    assert.equal(saved.startedAt, start.toISOString());
    assert.equal(saved.endedAt, end.toISOString());
  }
  await act(async () => {
    root.unmount();
  });
});

test("sleep Parar after Iniciar stays on the finished sleep editor", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<ReactiveSleep initial={emptyState()} />);
  });
  const start = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Iniciar",
  );
  assert.ok(start);
  await act(async () => {
    (start as HTMLElement).click();
  });
  assert.match(container.textContent ?? "", /Em curso/);
  const stop = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Parar",
  );
  assert.ok(stop);
  await act(async () => {
    (stop as HTMLElement).click();
  });
  assert.match(container.textContent ?? "", /Terminou/);
  assert.match(container.textContent ?? "", /Guardar/);
  assert.equal(
    [...container.querySelectorAll("button")].some(
      (button) => button.textContent?.trim() === "Iniciar",
    ),
    false,
  );
  await act(async () => {
    root.unmount();
  });
});

test("Guardar on an open sleep commits, closes, and keeps endedAt null", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const harness = makeApi(startSleep(emptyState(), start));
  let closed = false;
  let commits = 0;
  const api: DaybookApi = {
    ...harness.api,
    commit(recipe) {
      commits += 1;
      harness.api.commit(recipe);
      return true;
    },
  };
  const { container, root } = await renderInteractive(
    <SleepScreen onClose={() => {
      closed = true;
    }} />,
    api,
  );
  const save = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Guardar",
  );
  assert.ok(save);
  await act(async () => {
    (save as HTMLElement).click();
  });
  assert.equal(closed, true);
  assert.equal(commits, 1);
  const open = openSleep(harness.getStore());
  assert.ok(open);
  assert.equal(open.endedAt, null);
  await act(async () => {
    root.unmount();
  });
});

test("Guardar on a running breast keeps the start when the field is unchanged", async () => {
  const start = new Date(2026, 8, 28, 11, 59, 16);
  const harness = makeApi(startSide(emptyState(), "left", start));
  let closed = false;
  const { container, root } = await renderInteractive(
    <BreastScreen
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const save = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Guardar",
  );
  assert.ok(save);
  await act(async () => {
    (save as HTMLElement).click();
  });
  assert.equal(closed, true);
  const saved = harness.getStore().entries[0];
  assert.equal(saved.kind, "breast");
  if (saved.kind === "breast") {
    assert.equal(saved.startedAt, start.toISOString());
    assert.equal(saved.endedAt, null);
    assert.equal(saved.runs[0]?.startedAt, start.toISOString());
  }
  await act(async () => {
    root.unmount();
  });
});

test("Guardar on a paused breast keeps a typed pause duration", async () => {
  const start = new Date(2026, 8, 28, 11, 58, 0);
  const paused = new Date(2026, 8, 28, 12, 0, 0);
  let state = startSide(emptyState(), "left", start);
  const breast = openBreast(state);
  assert.ok(breast);
  state = pauseBreast(state, breast.id, paused);
  const harness = makeApi(state);
  let closed = false;
  const { container, root } = await renderInteractive(
    <BreastScreen
      onClose={() => {
        closed = true;
      }}
    />,
    { ...harness.api, now: paused.getTime() + 5 * 60_000 },
  );
  const pause = container.querySelector("#breast-pause");
  assert.ok(pause);
  const propsKey = Object.keys(pause).find((key) => key.startsWith("__reactProps"));
  assert.ok(propsKey);
  const props = reactProps(pause)[propsKey];
  await act(async () => {
    props.onChange?.({ target: { value: "00:02:00" } });
  });
  const save = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Guardar",
  );
  assert.ok(save);
  await act(async () => {
    (save as HTMLElement).click();
  });
  assert.equal(closed, true);
  const saved = harness.getStore().entries[0];
  assert.equal(saved.kind, "breast");
  if (saved.kind === "breast") {
    assert.equal(
      saved.endedAt,
      new Date(2026, 8, 28, 12, 2, 0).toISOString(),
    );
  }
  await act(async () => {
    root.unmount();
  });
});

test("breast Parar on the running side pauses and the duration stops increasing", async () => {
  const start = new Date(2026, 8, 28, 11, 59, 16);
  const harness = makeApi(startSide(emptyState(), "left", start));
  const { container, root } = await renderInteractive(
    <BreastScreen onClose={() => undefined} />,
    harness.api,
  );
  const stop = [...container.querySelectorAll("button")].find((button) =>
    (button.textContent ?? "").includes("Parar"),
  );
  assert.ok(stop);
  await act(async () => {
    (stop as HTMLElement).click();
  });
  const breast = openBreast(harness.getStore());
  assert.ok(breast);
  assert.equal(activeSide(breast), null);
  assert.equal(breast.endedAt, null);
  assert.equal(breast.runs[0]?.endedAt, new Date(mondayMs).toISOString());
  await act(async () => {
    root.unmount();
  });
});

test("prev-day moves to yesterday and hides the now mark", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  assert.match(container.textContent ?? "", /Hoje, segunda, 28 set\./);
  assert.ok(container.querySelector('[data-now-mark="true"]'));
  await clickFirst(container, '[data-action="prev-day"]');
  assert.match(container.textContent ?? "", /Ontem, domingo, 27 set\./);
  assert.equal(container.querySelector('[data-now-mark="true"]'), null);
  await act(async () => {
    root.unmount();
  });
});

test("next-day returns to today and restores the now mark", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  await clickFirst(container, '[data-action="prev-day"]');
  await clickFirst(container, '[data-action="next-day"]');
  assert.match(container.textContent ?? "", /Hoje, segunda, 28 set\./);
  assert.ok(container.querySelector('[data-now-mark="true"]'));
  await act(async () => {
    root.unmount();
  });
});

test("next-day is disabled on today and prev-day at the earliest bound", async () => {
  const sleepStart = new Date(2026, 8, 27, 10, 0, 0);
  const sleepEnd = new Date(2026, 8, 27, 11, 0, 0);
  let store = startSleep(emptyState(), sleepStart);
  store = stopSleep(store, store.entries[0].id, sleepEnd);
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(store).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  const next = container.querySelector('[data-action="next-day"]') as HTMLButtonElement;
  assert.ok(next);
  assert.equal(next.disabled, true);
  await clickFirst(container, '[data-action="prev-day"]');
  const prev = container.querySelector('[data-action="prev-day"]') as HTMLButtonElement;
  assert.ok(prev);
  assert.equal(prev.disabled, true);
  await act(async () => {
    root.unmount();
  });
});

test("today button returns to today after browsing back", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  await clickFirst(container, '[data-action="prev-day"]');
  assert.match(container.textContent ?? "", /Ontem, domingo, 27 set\./);
  await clickFirst(container, '[data-action="today"]');
  assert.match(container.textContent ?? "", /Hoje, segunda, 28 set\./);
  assert.ok(container.querySelector('[data-now-mark="true"]'));
  await act(async () => {
    root.unmount();
  });
});

test("arrow left on the day strip moves back one day", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  const strip = container.querySelector('[data-day-nav="true"]');
  assert.ok(strip);
  await act(async () => {
    strip!.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", {
        key: "ArrowLeft",
        bubbles: true,
      }) as unknown as Event,
    );
  });
  assert.match(container.textContent ?? "", /Ontem, domingo, 27 set\./);
  await act(async () => {
    root.unmount();
  });
});

test("a horizontal swipe on the day strip changes the day", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  await clickFirst(container, '[data-action="prev-day"]');
  assert.match(container.textContent ?? "", /Ontem, domingo, 27 set\./);
  const strip = container.querySelector('[data-day-nav="true"]');
  assert.ok(strip);
  await act(async () => {
    strip!.dispatchEvent(
      new dom.window.MouseEvent("pointerdown", {
        clientX: 300,
        clientY: 20,
        bubbles: true,
      }) as unknown as Event,
    );
    strip!.dispatchEvent(
      new dom.window.MouseEvent("pointerup", {
        clientX: 120,
        clientY: 20,
        bubbles: true,
      }) as unknown as Event,
    );
  });
  assert.match(container.textContent ?? "", /Hoje, segunda, 28 set\./);
  await act(async () => {
    root.unmount();
  });
});

test("a mostly vertical drag on the day strip does not change the day", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  assert.match(container.textContent ?? "", /Hoje, segunda, 28 set\./);
  const strip = container.querySelector('[data-day-nav="true"]');
  assert.ok(strip);
  await act(async () => {
    strip!.dispatchEvent(
      new dom.window.MouseEvent("pointerdown", {
        clientX: 100,
        clientY: 20,
        bubbles: true,
      }) as unknown as Event,
    );
    strip!.dispatchEvent(
      new dom.window.MouseEvent("pointerup", {
        clientX: 110,
        clientY: 120,
        bubbles: true,
      }) as unknown as Event,
    );
  });
  assert.match(container.textContent ?? "", /Hoje, segunda, 28 set\./);
  await act(async () => {
    root.unmount();
  });
});

test("home rows reflect the browsed day", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onStopSleep={() => undefined}
      onStopBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  assert.match(container.textContent ?? "", /17:51 - 17:56/);
  await clickFirst(container, '[data-action="prev-day"]');
  assert.doesNotMatch(container.textContent ?? "", /17:51 - 17:56/);
  await act(async () => {
    root.unmount();
  });
});

function StatefulTimeline({
  initialFilter = "all",
  initialPinned = null,
}: {
  initialFilter?: ActivityKind | "all";
  initialPinned?: string | null;
}) {
  const [filter, setFilter] = useState<string>(initialFilter);
  const [pinnedDay, setPinnedDay] = useState<string | null>(initialPinned);
  return (
    <TimelineScreen
      filter={filter}
      onFilter={setFilter}
      pinnedDay={pinnedDay}
      onPickDay={setPinnedDay}
    />
  );
}

test("timeline date picker jumps to that day and hides later days", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <StatefulTimeline />,
    api,
  );
  assert.ok(container.querySelector('[data-day="2026-09-28"]'));
  const input = container.querySelector('[data-action="timeline-day"]');
  assert.ok(input);
  const propsKey = Object.keys(input).find((key) => key.startsWith("__reactProps"));
  assert.ok(propsKey);
  const props = reactProps(input)[propsKey];
  await act(async () => {
    props.onChange?.({ target: { value: "2026-08-26" } });
  });
  assert.equal(container.querySelector('[data-day="2026-09-28"]'), null);
  assert.ok(container.querySelector('[data-day="2026-08-26"]'));
  assert.match(container.textContent ?? "", /Quarta, 26 ago\./);
  await act(async () => {
    root.unmount();
  });
});

function strictCommit(harness: ReturnType<typeof makeApi>): DaybookApi {
  return {
    ...harness.api,
    commit(recipe) {
      const before = harness.getStore();
      const next = recipe(before);
      if (next === before) return false;
      harness.api.commit(() => next);
      return true;
    },
  };
}

test("Guardar stores a medicine dose written with a comma", async () => {
  const harness = makeApi(emptyState());
  let closed = false;
  const { container, root } = await renderInteractive(
    <InstantScreen
      kind="medicine"
      onClose={() => {
        closed = true;
      }}
    />,
    strictCommit(harness),
  );
  await setField(container, "medicine-name", "Vitamina D");
  await setField(container, "medicine-amount", "2,5");
  const save = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Guardar",
  );
  assert.ok(save);
  await act(async () => {
    (save as HTMLElement).click();
  });
  assert.equal(closed, true);
  const entry = harness.getStore().entries[0];
  assert.equal(entry?.kind, "medicine");
  if (entry?.kind === "medicine") {
    assert.equal(entry.name, "Vitamina D");
    assert.equal(entry.amount, 2.5);
    assert.equal(entry.unit, "drops");
  }
  await act(async () => {
    root.unmount();
  });
});

test("Guardar on saúde uses the note when the title is empty", async () => {
  const harness = makeApi(emptyState());
  let closed = false;
  const { container, root } = await renderInteractive(
    <InstantScreen
      kind="health"
      onClose={() => {
        closed = true;
      }}
    />,
    strictCommit(harness),
  );
  const notes = container.querySelector("textarea");
  assert.ok(notes);
  await setControl(notes, "Febre");
  const save = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Guardar",
  );
  assert.ok(save);
  await act(async () => {
    (save as HTMLElement).click();
  });
  assert.equal(closed, true);
  const entry = harness.getStore().entries[0];
  assert.equal(entry?.kind, "health");
  if (entry?.kind === "health") {
    assert.equal(entry.title, "Febre");
    assert.equal(entry.note, "");
  }
  await act(async () => {
    root.unmount();
  });
});

test("Guardar on an empty medicine form stays open and says what is missing", async () => {
  const harness = makeApi(emptyState());
  let closed = false;
  const { container, root } = await renderInteractive(
    <InstantScreen
      kind="medicine"
      onClose={() => {
        closed = true;
      }}
    />,
    strictCommit(harness),
  );
  const save = [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Guardar",
  );
  assert.ok(save);
  await act(async () => {
    (save as HTMLElement).click();
  });
  assert.equal(closed, false);
  assert.equal(harness.getStore().entries.length, 0);
  assert.match(container.textContent ?? "", /Indica o nome/);
  await setField(container, "medicine-name", "Vitamina D");
  assert.doesNotMatch(container.textContent ?? "", /Indica o nome/);
  await setField(container, "medicine-amount", "2.");
  await act(async () => {
    (save as HTMLElement).click();
  });
  assert.equal(closed, false);
  assert.equal(harness.getStore().entries.length, 0);
  assert.match(container.textContent ?? "", /Indica o montante/);
  await setField(container, "medicine-amount", "");
  assert.doesNotMatch(container.textContent ?? "", /Indica o montante/);
  await act(async () => {
    root.unmount();
  });
});

test("timeline kind filter keeps only that kind on the strip", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <StatefulTimeline />,
    api,
  );
  assert.ok(container.querySelector(".daybook-strip-breast"));
  assert.ok(container.querySelector(".daybook-strip-mark-medicine"));
  await clickFirst(container, '[data-action="timeline-filter"][data-kind="sleep"]');
  assert.equal(
    container
      .querySelector('[data-action="timeline-filter"][data-kind="sleep"]')
      ?.getAttribute("aria-pressed"),
    "true",
  );
  assert.ok(container.querySelector(".daybook-strip-bar-sleep"));
  assert.equal(container.querySelector(".daybook-strip-breast"), null);
  assert.equal(container.querySelector(".daybook-strip-mark-medicine"), null);
  await clickFirst(container, '[data-action="timeline-filter-clear"]');
  assert.ok(container.querySelector(".daybook-strip-breast"));
  assert.ok(container.querySelector(".daybook-strip-mark-medicine"));
  await act(async () => {
    root.unmount();
  });
});

test("custom instant trash closes without saving on a new form", async () => {
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]!.id;
  const harness = makeApi(withType);
  let closed = false;
  let commits = 0;
  const api: DaybookApi = {
    ...harness.api,
    commit(recipe) {
      commits += 1;
      return harness.api.commit(recipe);
    },
  };
  const { container, root } = await renderInteractive(
    <CustomEventScreen
      typeId={typeId}
      onClose={() => {
        closed = true;
      }}
    />,
    api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  assert.equal(closed, true);
  assert.equal(commits, 0);
  await act(async () => {
    root.unmount();
  });
});

test("custom instant trash stays on the card when save fails", async () => {
  const at = new Date(2026, 8, 28, 14, 0, 0);
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]!.id;
  const logged = createCustomEntry(
    withType,
    { typeId, at: at.toISOString(), note: "" },
    at,
  );
  const entryId = logged.entries[0]!.id;
  const harness = makeApi(logged);
  let closed = false;
  const api: DaybookApi = {
    ...harness.api,
    commit() {
      return false;
    },
  };
  const { container, root } = await renderInteractive(
    <CustomEventScreen
      typeId={typeId}
      entryId={entryId}
      onClose={() => {
        closed = true;
      }}
    />,
    api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  await assertFailedRemoveKeepsDialog(container);
  assert.equal(closed, false);
  assert.equal(harness.getStore().entries[0]?.id, entryId);
  await act(async () => {
    root.unmount();
  });
});

test("custom timer trash stays on the card when save fails", async () => {
  const start = new Date(2026, 8, 28, 15, 0, 0);
  const withType = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  const typeId = withType.eventTypes[0]!.id;
  const running = startCustomTimer(withType, typeId, start);
  const entryId = running.entries[0]!.id;
  const harness = makeApi(running);
  let closed = false;
  const api: DaybookApi = {
    ...harness.api,
    commit() {
      return false;
    },
  };
  const { container, root } = await renderInteractive(
    <CustomEventScreen
      typeId={typeId}
      entryId={entryId}
      onClose={() => {
        closed = true;
      }}
    />,
    api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  await assertFailedRemoveKeepsDialog(container);
  assert.equal(closed, false);
  assert.equal(harness.getStore().entries[0]?.id, entryId);
  await act(async () => {
    root.unmount();
  });
});

test("event type remove stays in the dialog when save fails", async () => {
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const harness = makeApi(withType);
  const api: DaybookApi = {
    ...harness.api,
    commit() {
      return false;
    },
  };
  const { container, root } = await renderInteractive(
    <EventTypeScreen onClose={() => undefined} />,
    api,
  );
  const remove = container.querySelector('[aria-label="Remover Banho"]');
  assert.ok(remove);
  await act(async () => {
    (remove as HTMLElement).click();
  });
  await assertFailedRemoveKeepsDialog(container);
  assert.equal(harness.getStore().eventTypes.length, 1);
  await act(async () => {
    root.unmount();
  });
});

test("custom instant trash confirms then removes and closes", async () => {
  const at = new Date(2026, 8, 28, 14, 0, 0);
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]!.id;
  const logged = createCustomEntry(
    withType,
    { typeId, at: at.toISOString(), note: "" },
    at,
  );
  const entryId = logged.entries[0]!.id;
  const harness = makeApi(logged);
  let closed = false;
  const { container, root } = await renderInteractive(
    <CustomEventScreen
      typeId={typeId}
      entryId={entryId}
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const trash = container.querySelector('[data-action="trash"]');
  assert.ok(trash);
  await act(async () => {
    (trash as HTMLElement).click();
  });
  assert.match(container.textContent ?? "", /Remover este registo\?/);
  await clickFirst(container, '[data-action="delete-remove"]');
  assert.equal(closed, true);
  assert.equal(harness.getStore().entries.length, 0);
  await act(async () => {
    root.unmount();
  });
});

test("custom instant back closes delete confirm before discard", async () => {
  const at = new Date(2026, 8, 28, 14, 0, 0);
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]!.id;
  const logged = createCustomEntry(
    withType,
    { typeId, at: at.toISOString(), note: "warm" },
    at,
  );
  const entryId = logged.entries[0]!.id;
  const harness = makeApi(logged);
  let closed = false;
  const { container, root } = await renderInteractive(
    <CustomEventScreen
      typeId={typeId}
      entryId={entryId}
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const noteField = container.querySelector("textarea");
  assert.ok(noteField);
  await setControl(noteField, "warm bath");
  await act(async () => {
    const trash = container.querySelector('[data-action="trash"]');
    assert.ok(trash);
    (trash as HTMLElement).click();
  });
  await assertBackClearsConfirmThenAsksDiscard(container, () => closed);
  await assertBackDismissesOpenDiscard(container, () => closed);
  await act(async () => {
    root.unmount();
  });
});

test("event type back closes remove confirm before discard", async () => {
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const harness = makeApi(withType);
  let closed = false;
  const { container, root } = await renderInteractive(
    <EventTypeScreen
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const nameInput = container.querySelector("#event-type-name");
  assert.ok(nameInput);
  await setControl(nameInput, "Sol");
  const remove = container.querySelector('[aria-label="Remover Banho"]');
  assert.ok(remove);
  await act(async () => {
    (remove as HTMLElement).click();
  });
  await assertBackClearsConfirmThenAsksDiscard(container, () => closed);
  await assertBackDismissesOpenDiscard(container, () => closed);
  await act(async () => {
    root.unmount();
  });
});

test("sleep back closes delete confirm before discard", async () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const harness = makeApi(startSleep(emptyState(), start));
  let closed = false;
  const { container, root } = await renderInteractive(
    <SleepScreen
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const noteField = container.querySelector("textarea");
  assert.ok(noteField);
  await setControl(noteField, "late nap");
  await act(async () => {
    const trash = container.querySelector('[data-action="trash"]');
    assert.ok(trash);
    (trash as HTMLElement).click();
  });
  await assertBackClearsConfirmThenAsksDiscard(container, () => closed);
  await assertBackDismissesOpenDiscard(container, () => closed);
  await act(async () => {
    root.unmount();
  });
});

test("breast back closes delete confirm before discard", async () => {
  const start = new Date(2026, 8, 28, 11, 0, 0);
  const harness = makeApi(startSide(emptyState(), "left", start));
  let closed = false;
  const { container, root } = await renderInteractive(
    <BreastScreen
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const noteField = container.querySelector("textarea");
  assert.ok(noteField);
  await setControl(noteField, "left longer");
  await act(async () => {
    const trash = container.querySelector('[data-action="trash"]');
    assert.ok(trash);
    (trash as HTMLElement).click();
  });
  await assertBackClearsConfirmThenAsksDiscard(container, () => closed);
  await assertBackDismissesOpenDiscard(container, () => closed);
  await act(async () => {
    root.unmount();
  });
});

test("instant back closes delete confirm before discard", async () => {
  const at = new Date(2026, 8, 28, 13, 53, 0);
  const store = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    at,
  );
  const entryId = store.entries[0]!.id;
  const harness = makeApi(store);
  let closed = false;
  const { container, root } = await renderInteractive(
    <InstantScreen
      kind="medicine"
      entryId={entryId}
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const noteField = container.querySelector("textarea");
  assert.ok(noteField);
  await setControl(noteField, "with food");
  await act(async () => {
    const trash = container.querySelector('[data-action="trash"]');
    assert.ok(trash);
    (trash as HTMLElement).click();
  });
  await assertBackClearsConfirmThenAsksDiscard(container, () => closed);
  await assertBackDismissesOpenDiscard(container, () => closed);
  await act(async () => {
    root.unmount();
  });
});

test("custom timer back closes delete confirm before discard", async () => {
  const start = new Date(2026, 8, 28, 15, 0, 0);
  const withType = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  const typeId = withType.eventTypes[0]!.id;
  const running = startCustomTimer(withType, typeId, start);
  const entryId = running.entries[0]!.id;
  const harness = makeApi(running);
  let closed = false;
  const { container, root } = await renderInteractive(
    <CustomEventScreen
      typeId={typeId}
      entryId={entryId}
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const noteField = container.querySelector("textarea");
  assert.ok(noteField);
  await setControl(noteField, "park loop");
  await act(async () => {
    const trash = container.querySelector('[data-action="trash"]');
    assert.ok(trash);
    (trash as HTMLElement).click();
  });
  await assertBackClearsConfirmThenAsksDiscard(container, () => closed);
  await assertBackDismissesOpenDiscard(container, () => closed);
  await act(async () => {
    root.unmount();
  });
});

test("past sleep back dismisses an open discard sheet", async () => {
  const harness = makeApi(emptyState());
  let closed = false;
  const { container, root } = await renderInteractive(
    <SleepScreen
      onClose={() => {
        closed = true;
      }}
    />,
    harness.api,
  );
  const endField = container.querySelector("#past-sleep-end");
  assert.ok(endField);
  await setControl(endField, "2026-09-28T11:00");
  await clickFirst(container, '[aria-label="Back"]');
  await assertBackDismissesOpenDiscard(container, () => closed);
  await act(async () => {
    root.unmount();
  });
});
