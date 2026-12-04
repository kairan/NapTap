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
}));
const subscription = {
  toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "BKey", auth: "auth" } }),
} as unknown as PushSubscription;
vi.mock("./browser.ts", () => ({
  pushSupport: () => browser.support,
  permission: () => browser.permission,
  currentSubscription: async () => (browser.subscribed ? subscription : null),
  subscribe: async () => {
    browser.subscribed = true;
    return subscription;
  },
  unsubscribe: async () => {
    browser.subscribed = false;
  },
}));

const server = vi.hoisted(() => ({
  puts: [] as { secret: string; notifications: UpcomingNotification[] }[],
  deletes: [] as string[],
  answer: "ok" as "ok" | "unavailable" | "full" | "failed",
  deleteGate: null as Promise<void> | null,
}));
vi.mock("./client.ts", () => ({
  putReminderList: async (secret: string, _push: unknown, notifications: UpcomingNotification[]) => {
    server.puts.push({ secret, notifications });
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
  Object.assign(browser, { support: "supported", permission: "default", subscribed: false });
  Object.assign(server, { puts: [], deletes: [], answer: "ok", deleteGate: null });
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
  assert.equal(server.puts[0].notifications[0].body, "Lembrete das 20:00.");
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
