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

import assert from "node:assert/strict";
import test from "node:test";
import { act } from "react";
import { type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BreastScreen } from "@/daybook/breast-screen";
import { HomeScreen } from "@/daybook/home-screen";
import { sampleState } from "@/daybook/sample.ts";
import { InstantScreen } from "@/daybook/instant-screen";
import {
  createInstant,
  openBreast,
  openSleep,
  startSide,
  startSleep,
  stopSleep,
} from "@/daybook/log.ts";
import { emptyState } from "@/daybook/storage.ts";
import { SleepScreen } from "@/daybook/sleep-screen";
import {
  DaybookTestProvider,
  type DaybookApi,
} from "@/daybook/store.tsx";
import type { DaybookState } from "@/daybook/types.ts";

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
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <DaybookTestProvider value={api}>{ui}</DaybookTestProvider>,
    );
  });
  return { container, root };
}

async function clickFirst(container: ParentNode, selector: string) {
  const target = container.querySelector(selector);
  assert.ok(target, `missing selector: ${selector}`);
  await act(async () => {
    (target as HTMLElement).click();
  });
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
  assert.equal(closed, false);
  assert.ok(openBreast(harness.getStore()));
  await act(async () => {
    root.unmount();
  });
});

test("sleep inert control does not commit or close", async () => {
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
  const inert = container.querySelector('button[data-inert="true"]');
  assert.ok(inert);
  await act(async () => {
    (inert as HTMLElement).click();
  });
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
  assert.equal(closed, false);
  assert.equal(harness.getStore().entries[0]?.id, entryId);
  await act(async () => {
    root.unmount();
  });
});

test("home inline resume on the right calls onResumeBreast", async () => {
  const breastStart = new Date(2026, 8, 28, 11, 59, 16);
  const store = startSide(emptyState(), "left", breastStart);
  const resumed: ("left" | "right")[] = [];
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onPauseBreast={() => undefined}
      onResumeBreast={(side) => {
        resumed.push(side);
      }}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    makeApi(store).api,
  );
  const buttons = [...container.querySelectorAll("li button")].map(
    (button) => button.textContent?.trim() ?? "",
  );
  const resumeIndex = buttons.indexOf("Retomar");
  assert.ok(resumeIndex >= 0);
  const resumeButton = container.querySelectorAll("li button")[resumeIndex];
  assert.ok(resumeButton);
  await act(async () => {
    (resumeButton as HTMLElement).click();
  });
  assert.deepEqual(resumed, ["right"]);
  await act(async () => {
    root.unmount();
  });
});

test("completed home row does not open an editor", async () => {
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
      onPauseBreast={() => undefined}
      onResumeBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    makeApi(store).api,
  );
  const edit = container.querySelector('[data-action="edit-entry"]');
  assert.equal(edit === null, true);
  const row = [...container.querySelectorAll("li")].find((item) =>
    (item.textContent ?? "").includes("17:46"),
  );
  assert.ok(row);
  await act(async () => {
    (row as HTMLElement).click();
  });
  assert.deepEqual(edited, []);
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
      onPauseBreast={() => undefined}
      onResumeBreast={() => undefined}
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

test("home summary starts expanded and collapses the totals", async () => {
  const now = new Date(2026, 8, 28, 18, 9, 0).getTime();
  const api = { ...makeApi(sampleState()).api, now };
  const { container, root } = await renderInteractive(
    <HomeScreen
      onOpen={() => undefined}
      onEdit={() => undefined}
      onPauseBreast={() => undefined}
      onResumeBreast={() => undefined}
      onAvatar={() => undefined}
      onEditBirth={() => undefined}
    />,
    api,
  );
  assert.match(container.textContent ?? "", /1h 4min/);
  assert.match(container.textContent ?? "", /17:51 - 17:56/);
  const toggle = container.querySelector('[data-action="toggle-summary"]');
  assert.ok(toggle);
  await act(async () => {
    (toggle as HTMLElement).click();
  });
  assert.equal(container.querySelector('[data-summary="open"]'), null);
  assert.match(container.textContent ?? "", /17:51 - 17:56/);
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
      onPauseBreast={() => undefined}
      onResumeBreast={() => undefined}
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
  assert.ok(endInput instanceof dom.window.HTMLInputElement);
  assert.equal(endInput.value, "2026-09-28T17:14");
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
