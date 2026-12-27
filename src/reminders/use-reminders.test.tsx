import assert from "node:assert/strict";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import type { UpcomingNotification } from "@/naptap/domain/reminders.ts";
import { emptyState, LOG_KEY } from "@/naptap/storage/storage.ts";
import { LogProvider, resetLogMemoryForTests, useLog } from "@/naptap/storage/store.tsx";
import type { LogState } from "@/naptap/domain/types.ts";
import { setReminder } from "@/naptap/domain/log/reminders.ts";
import { DEVICE_KEY } from "./device.ts";
import { useReminders, type Reminders } from "./use-reminders.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The reminders hook with the browser's push and the server faked.

const browser = vi.hoisted(() => ({
  support: "supported" as "supported" | "needs-install" | "unsupported",
  permission: "default" as NotificationPermission,
  subscribed: false,
  /** The push service does not answer in time: browser.ts gives up and throws. */
  silent: false,
  /** The call still out past the limit; settles when the browser finishes after all. */
  late: new Promise<unknown>(() => {}),
  reads: 0,
  /** Set to hold the next reads of the subscription until it resolves. */
  readGate: null as Promise<unknown> | null,
}));
const subscription = {
  toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "BKey", auth: "auth" } }),
} as unknown as PushSubscription;
vi.mock("./browser.ts", async (original) => {
  const { PushSilence } = await original<typeof import("./browser.ts")>();
  const answer = () => {
    if (browser.silent) throw new PushSilence(browser.late);
  };
  return {
    PushSilence,
    pushSupport: () => browser.support,
    permission: () => browser.permission,
    currentSubscription: async () => {
      const { silent, late, subscribed } = browser;
      browser.reads += 1;
      await browser.readGate;
      if (silent) throw new PushSilence(late);
      return subscribed ? subscription : null;
    },
    subscribe: async () => {
      answer();
      browser.subscribed = true;
      return subscription;
    },
    unsubscribe: async () => {
      answer();
      browser.subscribed = false;
    },
  };
});

const server = vi.hoisted(() => ({
  puts: [] as { secret: string; notifications: UpcomingNotification[] }[],
  deletes: [] as string[],
  answer: "ok" as "ok" | "unavailable" | "full" | "failed",
  deleteGate: null as Promise<void> | null,
  putGate: null as Promise<unknown> | null,
}));
vi.mock("./client.ts", () => ({
  putReminderList: async (secret: string, _push: unknown, notifications: UpcomingNotification[]) => {
    server.puts.push({ secret, notifications });
    await server.putGate;
    return server.answer;
  },
  deleteReminderDevice: async (secret: string) => {
    server.deletes.push(secret);
    await server.deleteGate;
    return true;
  },
}));

let root: Root | null = null;
let container: HTMLDivElement;
let current: Reminders;
let commit: ReturnType<typeof useLog>["commit"];

function Probe({ onState }: { onState: (reminders: Reminders, log: ReturnType<typeof useLog>) => void }) {
  const reminders = useReminders();
  const log = useLog();
  useEffect(() => {
    onState(reminders, log);
  });
  return null;
}

function storeLog(state: LogState) {
  localStorage.setItem(LOG_KEY, JSON.stringify({ ...state, version: 1 }));
}

async function mount() {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <LogProvider>
        <Probe
          onState={(reminders, log) => {
            current = reminders;
            commit = log.commit;
          }}
        />
      </LogProvider>,
    );
  });
  await settle();
}

/** Lets the start-up check and the upload after a change run. */
async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1_000);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date(2026, 11, 4, 12, 0));
  vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "BPublicKey");
  localStorage.clear();
  resetLogMemoryForTests();
  Object.assign(browser, { support: "supported", permission: "default", subscribed: false, silent: false, late: new Promise<unknown>(() => {}), reads: 0, readGate: null });
  Object.assign(server, { puts: [], deletes: [], answer: "ok", deleteGate: null, putGate: null });
  vi.stubGlobal("Notification", {
    requestPermission: async () => {
      browser.permission = browser.permission === "denied" ? "denied" : "granted";
      return browser.permission;
    },
  });
  storeLog({ ...emptyState(), reminders: [{ target: { kind: "medicine" }, times: ["20:00"] }] });
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container?.remove();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("turning on asks for permission, keeps a device secret and sends the list from the stored log", async () => {
  await mount();
  assert.equal(current.status, "off");
  await act(() => current.turnOn());
  await settle();
  assert.equal(current.status, "on");
  assert.equal(current.sync.kind, "ok");
  const secret = localStorage.getItem(DEVICE_KEY);
  assert.ok(secret && /^[A-Za-z0-9_-]{43}$/.test(secret));
  assert.equal(server.puts.length, 1);
  assert.equal(server.puts[0].secret, secret);
  assert.equal(server.puts[0].notifications[0].body, "Lembrete: 20:00.");
});

test("a change to the log sends the new list once, and an unchanged one is not sent again", async () => {
  await mount();
  await act(() => current.turnOn());
  await settle();
  act(() => {
    commit((state) => setReminder(state, { kind: "medicine" }, { times: ["08:00", "20:00"] }));
  });
  await settle();
  assert.equal(server.puts.length, 2);
  assert.deepEqual(
    [...new Set(server.puts[1].notifications.map((n) => n.tag))].sort(),
    ["daily:medicine:08:00", "daily:medicine:20:00"],
  );
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await settle();
  assert.equal(server.puts.length, 2);
});

test("a phone that turned reminders on before opens with them on", async () => {
  localStorage.setItem(DEVICE_KEY, "a".repeat(43));
  Object.assign(browser, { permission: "granted", subscribed: true });
  await mount();
  assert.equal(current.status, "on");
  assert.equal(server.puts.length, 1);
});

test("a refused permission leaves reminders off and sends nothing", async () => {
  browser.permission = "denied";
  await mount();
  assert.equal(current.status, "denied");
  await act(() => current.turnOn());
  assert.equal(current.status, "denied");
  assert.equal(server.puts.length, 0);
  assert.ok(localStorage.getItem(DEVICE_KEY) === null);
});

test("a server that cannot take the list says so, and the retry sends it", async () => {
  server.answer = "unavailable";
  await mount();
  await act(() => current.turnOn());
  await settle();
  assert.equal(current.status, "on");
  assert.equal(current.sync.kind, "error");
  server.answer = "ok";
  act(() => {
    if (current.sync.kind === "error") current.sync.retry();
  });
  await settle();
  assert.equal(current.sync.kind, "ok");
  assert.equal(server.puts.length, 2);
});

test("turning off ends the subscription and tells the server; on again is the same device", async () => {
  await mount();
  await act(() => current.turnOn());
  await settle();
  const secret = localStorage.getItem(DEVICE_KEY);
  await act(() => current.turnOff());
  assert.equal(current.status, "off");
  assert.deepEqual(server.deletes, [secret]);
  assert.equal(browser.subscribed, false);
  await act(() => current.turnOn());
  await settle();
  assert.equal(current.status, "on");
  assert.equal(server.puts.at(-1)?.secret, secret);
});

test("a tab that says off reads its status again when shown, after another tab turned reminders on", async () => {
  await mount();
  assert.equal(current.status, "off");
  // The installed app turned them on; this tab was in the background.
  localStorage.setItem(DEVICE_KEY, "b".repeat(43));
  Object.assign(browser, { permission: "granted", subscribed: true });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await settle();
  await settle();
  assert.equal(current.status, "on");
  assert.equal(server.puts.length, 1);
});

test("a tab follows another tab that turns reminders on, through the channel", async () => {
  await mount();
  assert.equal(current.status, "off");
  localStorage.setItem(DEVICE_KEY, "c".repeat(43));
  Object.assign(browser, { permission: "granted", subscribed: true });
  const other = new BroadcastChannel("naptap.reminders");
  try {
    other.postMessage("changed");
    await settle();
    await settle();
  } finally {
    other.close();
  }
  assert.equal(current.status, "on");
  assert.equal(server.puts.length, 1);
});

test("a list that failed is sent again when the phone is back online", async () => {
  server.answer = "failed";
  await mount();
  await act(() => current.turnOn());
  await settle();
  assert.equal(current.sync.kind, "error");
  server.answer = "ok";
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  await settle();
  assert.equal(current.sync.kind, "ok");
  assert.equal(server.puts.length, 2);
});

test("an iPhone in a Safari tab is told to add NapTap to the home screen, and a build without the key is unavailable", async () => {
  browser.support = "needs-install";
  await mount();
  assert.equal(current.status, "needs-install");
  act(() => root?.unmount());
  root = null;
  browser.support = "supported";
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
  await mount();
  assert.equal(current.status, "unavailable");
});

test("an upload that waited out a turn-off stands down: no new subscription, no list sent", async () => {
  await mount();
  await act(() => current.turnOn());
  await settle();
  assert.equal(server.puts.length, 1);
  let release = () => {};
  server.deleteGate = new Promise((resolve) => {
    release = resolve;
  });
  // A change queues an upload; the parent turns reminders off before it runs.
  act(() => {
    commit((state) => setReminder(state, { kind: "medicine" }, { times: ["09:00"] }));
  });
  let off: Promise<void> = Promise.resolve();
  act(() => {
    off = current.turnOff();
  });
  await settle();
  release();
  await act(() => off);
  await settle();
  assert.equal(current.status, "off");
  assert.equal(server.puts.length, 1);
  assert.equal(browser.subscribed, false);
});

/** The app is shown again, as after switching apps. */
async function show() {
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await settle();
  await settle();
}

/** Read through a call: an assert on `current.sync.kind` narrows it for the rest of the test. */
const syncKind = () => current.sync.kind;

function later() {
  let finish: (value?: unknown) => void = () => {};
  const promise = new Promise<unknown>((resolve) => {
    finish = resolve;
  });
  return { promise, finish };
}

function turnedOnBefore() {
  localStorage.setItem(DEVICE_KEY, "d".repeat(43));
  Object.assign(browser, { permission: "granted", subscribed: true });
}

test("a push service that does not answer says so and frees the button, and the next tap turns reminders on", async () => {
  await mount();
  browser.silent = true;
  await act(() => current.turnOn());
  assert.equal(current.status, "off");
  assert.equal(current.failed, true);
  assert.equal(current.busy, false);
  assert.equal(server.puts.length, 0);
  browser.silent = false;
  await act(() => current.turnOn());
  await settle();
  assert.equal(current.status, "on");
  assert.equal(current.failed, false);
  assert.equal(server.puts.length, 1);
});

test("a turn-on that happens after the limit shows at once, without leaving the app", async () => {
  await mount();
  const { promise, finish } = later();
  Object.assign(browser, { silent: true, late: promise });
  await act(() => current.turnOn());
  assert.equal(current.failed, true);
  Object.assign(browser, { silent: false, subscribed: true });
  finish();
  await settle();
  await settle();
  assert.equal(current.status, "on");
  assert.equal(current.failed, false);
  assert.equal(server.puts.length, 1);
});

test("a turn-off that is not answered keeps reminders on and its notice, through a change and a return to the app", async () => {
  await mount();
  await act(() => current.turnOn());
  await settle();
  browser.silent = true;
  await act(() => current.turnOff());
  assert.equal(current.status, "on");
  assert.equal(current.failed, true);
  assert.equal(current.busy, false);
  assert.deepEqual(server.deletes, []);
  act(() => {
    commit((state) => setReminder(state, { kind: "medicine" }, { times: ["09:00"] }));
  });
  await settle();
  await show();
  assert.equal(current.status, "on");
  assert.equal(current.failed, true);
});

test("reminders that are on stay on when the push service is silent, and the list is sent when it is back", async () => {
  turnedOnBefore();
  await mount();
  assert.equal(server.puts.length, 1);
  browser.silent = true;
  act(() => {
    commit((state) => setReminder(state, { kind: "medicine" }, { times: ["09:00"] }));
  });
  await settle();
  assert.equal(current.status, "on");
  assert.equal(syncKind(), "error");
  browser.silent = false;
  act(() => {
    if (current.sync.kind === "error") current.sync.retry();
  });
  await settle();
  assert.equal(syncKind(), "ok");
  assert.equal(server.puts.length, 2);
  // Silent again with nothing new to send: the notice still goes once the service is back.
  browser.silent = true;
  await show();
  assert.equal(syncKind(), "error");
  browser.silent = false;
  await show();
  assert.equal(syncKind(), "ok");
  assert.equal(server.puts.length, 2);
});

test("a silent push service at start is not told as off, and its late answer is used without asking again", async () => {
  turnedOnBefore();
  const { promise, finish } = later();
  Object.assign(browser, { silent: true, late: promise });
  await mount();
  assert.equal(current.status, "unknown");
  assert.equal(current.failed, false);
  // Always slow: asking again would run out of time again.
  const { reads } = browser;
  await act(async () => finish(subscription));
  assert.equal(current.status, "on");
  assert.equal(browser.reads, reads);
});

test("a late answer to an older check says nothing once a newer one has answered", async () => {
  turnedOnBefore();
  const { promise, finish } = later();
  Object.assign(browser, { silent: true, late: promise });
  await mount();
  browser.silent = false;
  await show();
  assert.equal(current.status, "on");
  await act(async () => finish(null));
  assert.equal(current.status, "on");
});

test("retrying a list clears the notice at the tap, and taps do not pile up reads", async () => {
  turnedOnBefore();
  await mount();
  browser.silent = true;
  await show();
  assert.equal(syncKind(), "error");
  const retry = current.sync.kind === "error" ? current.sync.retry : () => {};
  const { promise, finish } = later();
  Object.assign(browser, { silent: false, readGate: promise });
  const { reads } = browser;
  act(retry);
  assert.equal(syncKind(), "loading");
  await settle();
  for (let tap = 0; tap < 4; tap += 1) {
    act(retry);
    await settle();
  }
  finish();
  browser.readGate = null;
  await settle();
  await settle();
  assert.equal(syncKind(), "ok");
  // The one that was out, and one more for what changed meanwhile.
  assert.equal(browser.reads - reads, 2);
});

test("a turn off goes before an upload that waits, and the change is sent if it fails", async () => {
  await mount();
  await act(() => current.turnOn());
  await settle();
  const { promise, finish } = later();
  // The first upload has read the log: what changes after it needs another.
  server.putGate = promise;
  const { reads } = browser;
  act(() => {
    commit((state) => setReminder(state, { kind: "medicine" }, { times: ["09:00"] }));
  });
  await settle();
  assert.equal(browser.reads - reads, 1);
  act(() => {
    commit((state) => setReminder(state, { kind: "medicine" }, { times: ["10:00"] }));
  });
  await settle();
  browser.silent = true;
  let off: Promise<void> = Promise.resolve();
  act(() => {
    off = current.turnOff();
  });
  finish();
  await act(() => off);
  assert.equal(browser.reads - reads, 1);
  assert.equal(current.failed, true);
  browser.silent = false;
  await settle();
  assert.equal(current.status, "on");
  assert.ok(server.puts.at(-1)?.notifications.some((n) => n.tag === "daily:medicine:10:00"));
});

test("a late turn-on shows where tabs cannot talk to each other", async () => {
  vi.stubGlobal("BroadcastChannel", undefined);
  await mount();
  const { promise, finish } = later();
  Object.assign(browser, { silent: true, late: promise });
  await act(() => current.turnOn());
  Object.assign(browser, { silent: false, subscribed: true });
  finish();
  await settle();
  assert.equal(current.status, "on");
  assert.equal(current.failed, false);
});

test("turning on again does not bring back an old upload notice", async () => {
  server.answer = "full";
  await mount();
  await act(() => current.turnOn());
  await settle();
  assert.equal(syncKind(), "error");
  browser.subscribed = false;
  await show();
  assert.equal(current.status, "off");
  await act(() => current.turnOn());
  assert.equal(current.status, "on");
  assert.equal(syncKind(), "idle");
});

test("a turn off that fails with nothing to send does not ask the push service again", async () => {
  await mount();
  await act(() => current.turnOn());
  await settle();
  browser.silent = true;
  const { reads } = browser;
  await act(() => current.turnOff());
  await settle();
  // An upload here would hold the lock the next try needs, and end in a notice about sending.
  assert.equal(browser.reads, reads);
  assert.equal(syncKind(), "ok");
});

test("a late turn-on does not bring back an old upload notice", async () => {
  server.answer = "full";
  await mount();
  await act(() => current.turnOn());
  await settle();
  assert.equal(syncKind(), "error");
  browser.subscribed = false;
  await show();
  assert.equal(syncKind(), "idle");
  const { promise, finish } = later();
  Object.assign(browser, { silent: true, late: promise });
  await act(() => current.turnOn());
  Object.assign(browser, { silent: false, subscribed: true });
  const { reads } = browser;
  await act(async () => {
    finish();
    await vi.advanceTimersByTimeAsync(100);
  });
  assert.equal(current.status, "on");
  assert.equal(syncKind(), "idle");
  // This tab does not hear its own message, which would have it ask twice.
  assert.equal(browser.reads - reads, 1);
});

test("the other tabs hear of a turn on, a turn off and a late one", async () => {
  await mount();
  const other = new BroadcastChannel("naptap.reminders");
  try {
    const heard = () => new Promise((resolve) => (other.onmessage = resolve));
    let message = heard();
    await act(() => current.turnOn());
    await message;
    message = heard();
    await act(() => current.turnOff());
    await message;
    const { promise, finish } = later();
    Object.assign(browser, { silent: true, late: promise });
    await act(() => current.turnOn());
    message = heard();
    finish();
    await message;
  } finally {
    other.close();
  }
});

test("the list is sent again after another tab turned reminders off and on", async () => {
  await mount();
  await act(() => current.turnOn());
  await settle();
  assert.equal(server.puts.length, 1);
  browser.subscribed = false;
  await show();
  assert.equal(current.status, "off");
  browser.subscribed = true;
  await show();
  await settle();
  assert.equal(current.status, "on");
  assert.equal(server.puts.length, 2);
});

test("a late answer does not hide that notifications were blocked meanwhile", async () => {
  turnedOnBefore();
  const { promise, finish } = later();
  Object.assign(browser, { silent: true, late: promise });
  await mount();
  assert.equal(current.status, "unknown");
  browser.permission = "denied";
  finish();
  await settle();
  assert.equal(current.status, "denied");
});

test("an older check that ends last does not undo a newer one", async () => {
  turnedOnBefore();
  const { promise, finish } = later();
  Object.assign(browser, { subscribed: false, readGate: promise });
  await mount();
  assert.equal(current.status, "checking");
  Object.assign(browser, { subscribed: true, readGate: null });
  await show();
  assert.equal(current.status, "on");
  finish();
  await settle();
  assert.equal(current.status, "on");
});

test("the notice of a failed turn-on does not come back when another tab turns reminders off later", async () => {
  await mount();
  browser.silent = true;
  await act(() => current.turnOn());
  assert.equal(current.failed, true);
  Object.assign(browser, { silent: false, subscribed: true });
  await show();
  assert.equal(current.status, "on");
  assert.equal(current.failed, false);
  browser.subscribed = false;
  await show();
  assert.equal(current.status, "off");
  assert.equal(current.failed, false);
});

test("the notice of a failed turn-on goes when the parent blocks notifications", async () => {
  await mount();
  browser.silent = true;
  await act(() => current.turnOn());
  assert.equal(current.failed, true);
  browser.permission = "denied";
  await show();
  assert.equal(current.status, "denied");
  assert.equal(current.failed, false);
});

test("the time the parent takes to answer the permission question is not counted, and a second tap waits", async () => {
  const { promise, finish } = later();
  let asked = 0;
  vi.stubGlobal("Notification", {
    requestPermission: async () => {
      asked += 1;
      await promise;
      browser.permission = "granted";
      return "granted";
    },
  });
  await mount();
  let turn: Promise<unknown> = Promise.resolve();
  act(() => {
    turn = Promise.all([current.turnOn(), current.turnOn()]);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5 * 60_000);
  });
  assert.equal(asked, 1);
  assert.equal(current.busy, true);
  assert.equal(current.failed, false);
  finish();
  await act(() => turn);
  await settle();
  assert.equal(current.status, "on");
});
