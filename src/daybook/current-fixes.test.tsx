import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import assert from "node:assert/strict";
import { test } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BreastScreen } from "@/daybook/breast-screen";
import { DaybookShell } from "@/daybook/shell";
import { InstantScreen } from "@/daybook/instant-screen";
import { SleepScreen } from "@/daybook/sleep-screen";
import { TimelineScreen } from "@/daybook/timeline-screen";
import {
  DaybookTestProvider,
  type DaybookApi,
} from "@/daybook/store.tsx";
import {
  createInstant,
  openSleep,
  pauseBreast,
  startSide,
  startSleep,
  stopSleep,
} from "@/daybook/log.ts";
import { emptyState } from "@/daybook/storage.ts";
import type { DaybookState } from "@/daybook/types.ts";

const mondayMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

function Host({
  initial,
  failWrites = false,
  children,
}: {
  initial: DaybookState;
  failWrites?: boolean;
  children: (bag: { getStore: () => DaybookState }) => ReactNode;
}) {
  const [store, setStore] = useState(initial);
  const [saveError, setSaveError] = useState(false);
  const api: DaybookApi = {
    now: mondayMs,
    ready: true,
    recovered: false,
    saveError,
    showLegacyHint: false,
    store,
    dismissLegacyHint() {},
    commit(recipe) {
      const next = recipe(store);
      if (next === store) return false;
      if (failWrites) {
        setSaveError(true);
        return false;
      }
      setStore(next);
      setSaveError(false);
      return true;
    },
  };
  return (
    <DaybookTestProvider value={api}>
      {children({ getStore: () => store })}
    </DaybookTestProvider>
  );
}

async function renderHost(
  initial: DaybookState,
  render: (bag: { getStore: () => DaybookState }) => ReactNode,
  failWrites = false,
): Promise<{ container: HTMLDivElement; root: Root }> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <Host initial={initial} failWrites={failWrites}>
        {render}
      </Host>,
    );
  });
  return { container, root };
}

async function click(container: ParentNode, selector: string) {
  const target = container.querySelector(selector);
  assert.ok(target, `missing ${selector}`);
  await act(async () => {
    (target as HTMLElement).click();
  });
}

async function setLocal(container: ParentNode, id: string, value: string) {
  const input = container.querySelector(`#${id}`);
  assert.ok(input, `missing #${id}`);
  const propsKey = Object.keys(input).find((key) => key.startsWith("__reactProps"));
  assert.ok(propsKey);
  const props = (
    input as unknown as Record<string, { onChange?: (event: { target: { value: string } }) => void }>
  )[propsKey];
  await act(async () => {
    props.onChange?.({ target: { value } });
  });
}

function buttonByText(container: ParentNode, text: string): HTMLElement {
  const button = [...container.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === text,
  );
  assert.ok(button, `missing button ${text}`);
  return button;
}

async function clickText(container: ParentNode, text: string) {
  const button = buttonByText(container, text);
  await act(async () => {
    button.click();
  });
}

function finishedSleep(): DaybookState {
  const started = startSleep(emptyState(), new Date(2026, 8, 28, 10, 0, 0));
  const id = openSleep(started)!.id;
  return stopSleep(started, id, new Date(2026, 8, 28, 11, 0, 0));
}

test("C1 medicine name label in Portuguese", async () => {
  const { container, root } = await renderHost(emptyState(), () => (
    <InstantScreen kind="medicine" onClose={() => undefined} />
  ));
  assert.match(container.innerHTML, />Nome</);
  assert.doesNotMatch(container.innerHTML, />Grupo</);
  assert.doesNotMatch(container.innerHTML, /lucide-folder/);
  await act(async () => {
    root.unmount();
  });
});

test("C2 medicine name label in English", async () => {
  const { container, root } = await renderHost(
    { ...emptyState(), locale: "en" },
    () => <InstantScreen kind="medicine" onClose={() => undefined} />,
  );
  assert.match(container.innerHTML, />Name</);
  assert.doesNotMatch(container.innerHTML, />Group</);
  assert.doesNotMatch(container.innerHTML, /lucide-folder/);
  await act(async () => {
    root.unmount();
  });
});

test("C3 finished sleep has no pause row", async () => {
  const state = finishedSleep();
  const id = state.entries[0]!.id;
  const { container, root } = await renderHost(state, () => (
    <SleepScreen entryId={id} onClose={() => undefined} />
  ));
  assert.doesNotMatch(container.innerHTML, />Pausa</);
  assert.doesNotMatch(container.innerHTML, />Pause</);
  await act(async () => {
    root.unmount();
  });
});

test("C4 paused breast keeps an editable pause row", async () => {
  const started = startSide(emptyState(), "left", new Date(2026, 8, 28, 11, 0, 0));
  const breast = started.entries[0]!;
  assert.equal(breast.kind, "breast");
  const paused = pauseBreast(started, breast.id, new Date(2026, 8, 28, 11, 10, 0));
  const { container, root } = await renderHost(paused, () => (
    <BreastScreen entryId={breast.id} onClose={() => undefined} />
  ));
  assert.match(container.innerHTML, />Pausa</);
  assert.ok(container.querySelector("#breast-pause"));
  await act(async () => {
    root.unmount();
  });
  const { container: enBox, root: enRoot } = await renderHost(
    { ...paused, locale: "en" },
    () => <BreastScreen entryId={breast.id} onClose={() => undefined} />,
  );
  assert.match(enBox.innerHTML, />Pause</);
  assert.ok(enBox.querySelector("#breast-pause"));
  await act(async () => {
    enRoot.unmount();
  });
});

test("C8 delete confirm in Portuguese", async () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 10, 0, 0));
  const { container, root } = await renderHost(state, () => (
    <SleepScreen onClose={() => undefined} />
  ));
  await click(container, '[data-action="trash"]');
  assert.match(container.innerHTML, /Remover este registo\?/);
  assert.ok(buttonByText(container, "Manter"));
  assert.ok(buttonByText(container, "Remover"));
  assert.equal(container.querySelectorAll('[data-action="trash"]').length, 1);
  await act(async () => {
    root.unmount();
  });
});

test("C9 delete confirm in English", async () => {
  const state = startSleep(
    { ...emptyState(), locale: "en" },
    new Date(2026, 8, 28, 10, 0, 0),
  );
  const { container, root } = await renderHost(state, () => (
    <SleepScreen onClose={() => undefined} />
  ));
  await click(container, '[data-action="trash"]');
  assert.match(container.innerHTML, /Remove this from the log\?/);
  assert.ok(buttonByText(container, "Keep"));
  assert.ok(buttonByText(container, "Remove"));
  await act(async () => {
    root.unmount();
  });
});

test("C10 keep leaves the sleep and the logger open", async () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 10, 0, 0));
  let closed = false;
  let count = 0;
  const { container, root } = await renderHost(state, ({ getStore }) => {
    count = getStore().entries.length;
    return (
      <SleepScreen
        onClose={() => {
          closed = true;
        }}
      />
    );
  });
  await click(container, '[data-action="trash"]');
  await click(container, '[data-action="delete-keep"]');
  assert.ok(container.querySelector('[data-action="delete-confirm"]') === null);
  assert.ok(container.querySelector('[data-action="trash"]'));
  assert.equal(closed, false);
  assert.equal(count, 1);
  await act(async () => {
    root.unmount();
  });
});

test("C11 remove deletes the sleep and closes", async () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 10, 0, 0));
  let store = state;
  let closed = false;
  const { container, root } = await renderHost(state, ({ getStore }) => {
    store = getStore();
    return (
      <SleepScreen
        onClose={() => {
          closed = true;
        }}
      />
    );
  });
  await click(container, '[data-action="trash"]');
  await click(container, '[data-action="delete-remove"]');
  assert.equal(store.entries.length, 0);
  assert.equal(closed, true);
  await act(async () => {
    root.unmount();
  });
});

test("C12 failed remove keeps the sleep and shows the save notice", async () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 10, 0, 0));
  let getStore: () => DaybookState = () => state;
  const { container, root } = await renderHost(
    state,
    (bag) => {
      getStore = bag.getStore;
      return <DaybookShell />;
    },
    true,
  );
  const glyph = container.querySelector(".daybook-glyph-circle.daybook-glyph-sleep");
  assert.ok(glyph);
  await act(async () => {
    glyph.closest("button")!.click();
  });
  await click(container, '[data-action="trash"]');
  await click(container, '[data-action="delete-remove"]');
  assert.match(container.innerHTML, /Não foi possível guardar neste telemóvel\./);
  assert.equal(getStore().entries.length, 1);
  assert.ok(container.querySelector('[data-action="delete-confirm"]'));
  await act(async () => {
    root.unmount();
  });

  const english = startSleep(
    { ...emptyState(), locale: "en" },
    new Date(2026, 8, 28, 10, 0, 0),
  );
  let englishStore: () => DaybookState = () => english;
  const { container: enBox, root: enRoot } = await renderHost(
    english,
    (bag) => {
      englishStore = bag.getStore;
      return <DaybookShell />;
    },
    true,
  );
  const enGlyph = enBox.querySelector(".daybook-glyph-circle.daybook-glyph-sleep");
  assert.ok(enGlyph);
  await act(async () => {
    enGlyph.closest("button")!.click();
  });
  await click(enBox, '[data-action="trash"]');
  await click(enBox, '[data-action="delete-remove"]');
  assert.match(enBox.innerHTML, /Could not save on this phone\./);
  assert.equal(englishStore().entries.length, 1);
  await act(async () => {
    enRoot.unmount();
  });
});

test("back closes delete confirm before discard", async () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 10, 0, 0));
  let closed = false;
  const { container, root } = await renderHost(state, () => (
    <SleepScreen
      onClose={() => {
        closed = true;
      }}
    />
  ));
  await setLocal(container, "sleep-start", "2026-09-28T09:30");
  await click(container, '[data-action="trash"]');
  await click(container, '[aria-label="Back"]');
  assert.ok(container.querySelector('[data-action="delete-confirm"]') === null);
  assert.ok(container.querySelector('[data-action="discard-leave"]') === null);
  assert.equal(closed, false);
  await click(container, '[aria-label="Back"]');
  assert.ok(container.querySelector('[data-action="discard-leave"]'));
  assert.equal(closed, false);
  await click(container, '[aria-label="Back"]');
  assert.ok(container.querySelector('[data-action="discard-leave"]') === null);
  assert.equal(closed, false);
  await act(async () => {
    root.unmount();
  });
});

test("C13 new medicine trash closes without a confirm", async () => {
  let closed = false;
  let count = 0;
  const { container, root } = await renderHost(emptyState(), ({ getStore }) => {
    count = getStore().entries.length;
    return (
      <InstantScreen
        kind="medicine"
        onClose={() => {
          closed = true;
        }}
      />
    );
  });
  await click(container, '[data-action="trash"]');
  assert.ok(container.querySelector('[data-action="delete-confirm"]') === null);
  assert.equal(closed, true);
  assert.equal(count, 0);
  await act(async () => {
    root.unmount();
  });
});

test("C14 idle sleep screen offers a past sleep form", async () => {
  const { container, root } = await renderHost(emptyState(), () => (
    <SleepScreen onClose={() => undefined} />
  ));
  assert.ok(buttonByText(container, "Iniciar"));
  assert.match(container.innerHTML, />Começou</);
  assert.match(container.innerHTML, />Terminou</);
  assert.ok(buttonByText(container, "Guardar"));
  await act(async () => {
    root.unmount();
  });
  const { container: enBox, root: enRoot } = await renderHost(
    { ...emptyState(), locale: "en" },
    () => <SleepScreen onClose={() => undefined} />,
  );
  assert.ok(buttonByText(enBox, "Start"));
  assert.match(enBox.innerHTML, />Started</);
  assert.match(enBox.innerHTML, />Ended</);
  assert.ok(buttonByText(enBox, "Save"));
  await act(async () => {
    enRoot.unmount();
  });
});

test("C15 guardar stores a 10:00 to 11:00 sleep", async () => {
  let store = emptyState();
  let closed = false;
  const { container, root } = await renderHost(emptyState(), ({ getStore }) => {
    store = getStore();
    return (
      <SleepScreen
        onClose={() => {
          closed = true;
        }}
      />
    );
  });
  await setLocal(container, "past-sleep-start", "2026-09-28T10:00");
  await setLocal(container, "past-sleep-end", "2026-09-28T11:00");
  await clickText(container, "Guardar");
  assert.equal(store.entries.length, 1);
  const sleep = store.entries[0];
  assert.equal(sleep?.kind, "sleep");
  if (sleep?.kind === "sleep") {
    assert.equal(Date.parse(sleep.startedAt), new Date(2026, 8, 28, 10, 0).getTime());
    assert.equal(sleep.endedAt === null, false);
    assert.equal(Date.parse(sleep.endedAt ?? ""), new Date(2026, 8, 28, 11, 0).getTime());
  }
  assert.equal(closed, true);
  await act(async () => {
    root.unmount();
  });
});

test("C16 end before start does not save", async () => {
  let count = -1;
  const { container, root } = await renderHost(emptyState(), ({ getStore }) => {
    count = getStore().entries.length;
    return <SleepScreen onClose={() => undefined} />;
  });
  await setLocal(container, "past-sleep-start", "2026-09-28T11:00");
  await setLocal(container, "past-sleep-end", "2026-09-28T10:00");
  await clickText(container, "Guardar");
  assert.equal(count, 0);
  assert.ok(container.querySelector("#past-sleep-end"));
  assert.match(
    container.textContent ?? "",
    /Indica um início e um fim no passado\. O fim não pode ser antes do início\./,
  );
  await act(async () => {
    root.unmount();
  });
});

test("C17 a future end does not save", async () => {
  let count = -1;
  const { container, root } = await renderHost(emptyState(), ({ getStore }) => {
    count = getStore().entries.length;
    return <SleepScreen onClose={() => undefined} />;
  });
  await setLocal(container, "past-sleep-start", "2026-09-28T10:00");
  await setLocal(container, "past-sleep-end", "2026-09-28T13:00");
  await clickText(container, "Guardar");
  assert.equal(count, 0);
  assert.ok(container.querySelector("#past-sleep-end"));
  await setLocal(container, "past-sleep-start", "2026-09-28T13:00");
  await setLocal(container, "past-sleep-end", "2026-09-28T12:00");
  await clickText(container, "Guardar");
  assert.equal(count, 0);
  assert.ok(container.querySelector("#past-sleep-end"));
  await act(async () => {
    root.unmount();
  });
});

test("C18 an open sleep hides the past sleep form", async () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 10, 0, 0));
  let count = 0;
  const { container, root } = await renderHost(state, ({ getStore }) => {
    count = getStore().entries.length;
    return <SleepScreen onClose={() => undefined} />;
  });
  assert.ok(container.querySelector("#past-sleep-end") === null);
  assert.match(container.innerHTML, /Em curso/);
  assert.equal(count, 1);
  await act(async () => {
    root.unmount();
  });
});

test("back on a changed past sleep asks before closing", async () => {
  let closed = false;
  const clean = await renderHost(emptyState(), () => (
    <SleepScreen
      onClose={() => {
        closed = true;
      }}
    />
  ));
  await click(clean.container, '[aria-label="Back"]');
  assert.equal(closed, true);
  await act(async () => {
    clean.root.unmount();
  });

  closed = false;
  let count = 0;
  const { container, root } = await renderHost(emptyState(), ({ getStore }) => {
    count = getStore().entries.length;
    return (
      <SleepScreen
        onClose={() => {
          closed = true;
        }}
      />
    );
  });
  await setLocal(container, "past-sleep-end", "2026-09-28T11:00");
  await click(container, '[aria-label="Back"]');
  assert.equal(closed, false);
  assert.ok(container.querySelector('[data-action="discard-leave"]'));
  await click(container, '[aria-label="Back"]');
  assert.ok(container.querySelector('[data-action="discard-leave"]') === null);
  assert.equal(closed, false);
  await click(container, '[aria-label="Back"]');
  assert.ok(container.querySelector('[data-action="discard-leave"]'));
  await click(container, '[data-action="discard-leave"]');
  assert.equal(closed, true);
  assert.equal(count, 0);
  await act(async () => {
    root.unmount();
  });
});

test("C19 circle caption uses text-sm", async () => {
  const { container, root } = await renderHost(finishedSleep(), () => <DaybookShell />);
  const glyph = container.querySelector(".daybook-glyph-circle.daybook-glyph-sleep");
  assert.ok(glyph);
  const caption = [...(glyph.closest("button")?.querySelectorAll("span") ?? [])].find((span) =>
    span.className.includes("text-sm"),
  );
  assert.ok(caption);
  assert.match(caption.className, /\btext-sm\b/);
  assert.doesNotMatch(caption.className, /text-\[10px\]/);
  await act(async () => {
    root.unmount();
  });
});

test("C20 home has no search or notifications", async () => {
  const { container, root } = await renderHost(emptyState(), () => <DaybookShell />);
  assert.ok(container.querySelector('[aria-label="Search"]') === null);
  assert.ok(container.querySelector('[aria-label="Notifications"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("C21 home rows have no comment or download icon", async () => {
  const at = new Date(2026, 8, 28, 11, 0, 0);
  const state = createInstant(
    emptyState(),
    { kind: "medicine", name: "Vitamina D", amount: 2, unit: "drops", at: at.toISOString(), note: "" },
    at,
  );
  const { container, root } = await renderHost(state, () => <DaybookShell />);
  assert.doesNotMatch(container.innerHTML, /lucide-message-circle/);
  assert.doesNotMatch(container.innerHTML, /lucide-download/);
  await act(async () => {
    root.unmount();
  });
});

test("C22 loggers omit group attachments and plus", async () => {
  const sleep = startSleep(emptyState(), new Date(2026, 8, 28, 10, 0, 0));
  const breast = startSide(emptyState(), "left", new Date(2026, 8, 28, 11, 0, 0));
  const { container: sleepBox, root: sleepRoot } = await renderHost(sleep, () => (
    <SleepScreen onClose={() => undefined} />
  ));
  assert.doesNotMatch(sleepBox.innerHTML, />Grupo</);
  assert.doesNotMatch(sleepBox.innerHTML, />Anexos</);
  assert.ok(sleepBox.querySelector('[aria-label="Add"]') === null);
  await act(async () => {
    sleepRoot.unmount();
  });
  const breastId = breast.entries[0]!.id;
  const { container: breastBox, root: breastRoot } = await renderHost(breast, () => (
    <BreastScreen entryId={breastId} onClose={() => undefined} />
  ));
  assert.doesNotMatch(breastBox.innerHTML, />Grupo</);
  assert.doesNotMatch(breastBox.innerHTML, />Anexos</);
  assert.ok(breastBox.querySelector('[aria-label="Add"]') === null);
  await act(async () => {
    breastRoot.unmount();
  });
  const { container: medBox, root: medRoot } = await renderHost(emptyState(), () => (
    <InstantScreen kind="medicine" onClose={() => undefined} />
  ));
  assert.doesNotMatch(medBox.innerHTML, />Grupo</);
  assert.doesNotMatch(medBox.innerHTML, />Anexos</);
  assert.ok(medBox.querySelector('[aria-label="Add"]') === null);
  await act(async () => {
    medRoot.unmount();
  });
});

test("C23 timeline has no download control", async () => {
  const { container, root } = await renderHost(emptyState(), () => (
    <TimelineScreen
      filter="all"
      onFilter={() => undefined}
      pinnedDay={null}
      onPickDay={() => undefined}
    />
  ));
  assert.ok(container.querySelector('[aria-label="Download"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("C24 nav is home timeline and account", async () => {
  const { container, root } = await renderHost(emptyState(), () => <DaybookShell />);
  assert.match(container.innerHTML, />Início</);
  assert.match(container.innerHTML, />Linha de tempo</);
  assert.match(container.innerHTML, />Conta</);
  assert.doesNotMatch(container.innerHTML, />Estatísticas</);
  assert.doesNotMatch(container.innerHTML, />Desenvolvimento</);
  await act(async () => {
    root.unmount();
  });
  const { container: enBox, root: enRoot } = await renderHost(
    { ...emptyState(), locale: "en" },
    () => <DaybookShell />,
  );
  assert.match(enBox.innerHTML, />Home</);
  assert.match(enBox.innerHTML, />Timeline</);
  assert.match(enBox.innerHTML, />Account</);
  assert.doesNotMatch(enBox.innerHTML, />Statistics</);
  assert.doesNotMatch(enBox.innerHTML, />Development</);
  await act(async () => {
    enRoot.unmount();
  });
});

test("C25 the sleep circle opens the logger without logging", async () => {
  let count = -1;
  const { container, root } = await renderHost(emptyState(), ({ getStore }) => {
    count = getStore().entries.length;
    return <DaybookShell />;
  });
  const glyph = container.querySelector(".daybook-glyph-circle.daybook-glyph-sleep");
  assert.ok(glyph);
  await act(async () => {
    glyph.closest("button")!.click();
  });
  assert.ok(buttonByText(container, "Iniciar"));
  assert.equal(count, 0);
  await act(async () => {
    root.unmount();
  });
});

test("C26 the prediction sentence stays on the home", async () => {
  const { container, root } = await renderHost(emptyState(), () => <DaybookShell />);
  assert.match(container.innerHTML, /A hora da soneca segue a idade do bebé\./);
  await act(async () => {
    root.unmount();
  });
});
