import assert from "node:assert/strict";
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import { withLock } from "@/backup/lock.ts";
import { BACKUP_LOCK_NAME } from "@/backup/record.ts";
import { INBOX_LOCK_NAME } from "@/inbox/record.ts";
import { useNewVersion } from "./use-new-version.ts";
import { RUNNING_VERSION } from "./version.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let reload: ReturnType<typeof vi.fn>;
let visibility: "visible" | "hidden";
let answer: (version: string) => void;

function App({ canReload }: { canReload: boolean }) {
  useNewVersion(canReload);
  return null;
}

async function render(canReload: boolean) {
  await act(async () => root.render(<App canReload={canReload} />));
}

async function settle() {
  await act(async () => {
    for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function show(state: "visible" | "hidden" = "visible") {
  visibility = state;
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
}

beforeEach(async () => {
  visibility = "visible";
  reload = vi.fn();
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  vi.spyOn(window.location, "reload").mockImplementation(reload as () => void);
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answer = (version) => resolve(Response.json({ version }));
        }),
    ),
  );
  root = createRoot(document.createElement("div"));
  await render(true);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("coming back to a new version loads it; opening the app does not ask", async () => {
  assert.equal(vi.mocked(fetch).mock.calls.length, 0);
  await show();
  answer("new");
  await settle();
  assert.equal(reload.mock.calls.length, 1);
});

test("the same version stays", async () => {
  await show();
  answer(RUNNING_VERSION);
  await settle();
  assert.equal(reload.mock.calls.length, 0);
});

test("a touch before the answer keeps the app, and the next return loads the new version", async () => {
  await show();
  window.dispatchEvent(new Event("pointerdown"));
  answer("new");
  await settle();
  assert.equal(reload.mock.calls.length, 0);

  await show("hidden");
  await show();
  answer("new");
  await settle();
  assert.equal(reload.mock.calls.length, 1);
});

test("a form that opened while the question was out keeps the app", async () => {
  await show();
  await render(false);
  answer("new");
  await settle();
  assert.equal(reload.mock.calls.length, 0);
});

test("an answer that arrives after the app was hidden again does nothing", async () => {
  await show();
  await show("hidden");
  answer("new");
  await settle();
  assert.equal(reload.mock.calls.length, 0);
});

for (const name of [BACKUP_LOCK_NAME, INBOX_LOCK_NAME]) {
  test(`a run under ${name} ends before the reload`, async () => {
    let end = () => {};
    const run = withLock(name, () => new Promise<void>((resolve) => (end = resolve)));
    await show();
    answer("new");
    await settle();
    assert.equal(reload.mock.calls.length, 0);

    await act(async () => {
      end();
      await run;
    });
    await settle();
    assert.equal(reload.mock.calls.length, 1);
  });
}

test("a notice the pull sets as it ends keeps the app", async () => {
  let land = () => {};
  function Pulling() {
    const [landed, setLanded] = useState(false);
    useEffect(() => {
      land = () => setLanded(true);
    }, []);
    return <App canReload={!landed} />;
  }
  await act(async () => root.render(<Pulling />));
  let end = () => {};
  const pull = withLock(INBOX_LOCK_NAME, async () => {
    await new Promise<void>((resolve) => (end = resolve));
    land();
  });
  await show();
  answer("new");
  await settle();
  // Drawn by React's own scheduler, as in the browser: act() would draw the notice at once.
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  env.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    end();
    await pull;
    for (let turn = 0; turn < 10; turn += 1) await new Promise((resolve) => setTimeout(resolve, 1));
  } finally {
    env.IS_REACT_ACT_ENVIRONMENT = true;
  }
  assert.equal(reload.mock.calls.length, 0);
});

test("an app that goes away while it waits to be drawn lets go of both locks", async () => {
  let end = () => {};
  const pull = withLock(INBOX_LOCK_NAME, () => new Promise<void>((resolve) => (end = resolve)));
  await show();
  answer("new");
  await settle();
  // act() holds the draw back until it ends, so the app is gone before its turn comes.
  await act(async () => {
    end();
    await pull;
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    root.unmount();
  });
  const free: string[] = [];
  for (const name of [BACKUP_LOCK_NAME, INBOX_LOCK_NAME]) void withLock(name, async () => void free.push(name));
  await settle();
  assert.deepEqual(free, [BACKUP_LOCK_NAME, INBOX_LOCK_NAME]);
  assert.equal(reload.mock.calls.length, 0);
});
