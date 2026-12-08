import type { UpcomingNotification } from "@/naptap/domain/reminders.ts";
import { DEVICE_KEPT_MS, DEVICE_STARTS_KEPT_MS, NOTIFICATION_KEPT_MS } from "../limits.ts";

// The reminders' part of the store (ADR 0012): one row per device, keyed by the SHA-256 of its
// secret, holding its push subscription and the list the phone last sent. No account, no log.

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

export type StoredNotification = UpcomingNotification & { sent: boolean };

export type ReminderDeviceRow = { push: PushTarget; updatedAt: number; notifications: StoredNotification[] };

export type ReminderData = {
  /** Keyed by `deviceKey(hash)`: the hash comes from a secret the client chose. */
  reminderDevices: Record<string, ReminderDeviceRow>;
  /** Each new device, by the hash of the network that started it, for the per-network limit. */
  reminderStarts: { network: string; device: string; at: number }[];
};

export function emptyReminderData(): ReminderData {
  return { reminderDevices: {}, reminderStarts: [] };
}

export const deviceKey = (hash: string) => `d:${hash}`;
const deviceOf = (key: string) => key.slice(2);

/** A notification that has come due, claimed for sending: no other run sends it. */
export type DueReminder = { device: string; push: PushTarget; at: number; title: string; body: string; tag: string };

/**
 * "full": the server holds its most devices. "busy": the caller's network started its most
 * devices today. Either way nothing is stored, and a device already known never hears them.
 */
export type PutRemindersResult = "ok" | "full" | "busy";

/** The per-network limit on new devices: `key` is the hash of the caller's network. */
export type NetworkLimit = { key: string; max: number };

export type PruneCounts = { devices: number; notifications: number };

/** A notification is the same one when its tag and its time are. */
export const notificationKey = (n: Pick<UpcomingNotification, "tag" | "at">) => `${n.at}|${n.tag}`;

export interface ReminderStore {
  /**
   * Replaces the device's push subscription and its whole list, and takes the subscription from
   * any other device that had it: a subscription is one phone's, so one endpoint is one device,
   * and that phone's last list is this one's last list.
   * A notification in the last list keeps its sent mark (same tag, same time). One that is new
   * and already past is stored as sent: it was not on the server when it came due, so the parent
   * never had it, and sending it now (a time added after it passed, an entry edited) is late news.
   * When the device is new and its subscription is too: "full" when there are `maxDevices`
   * already, "busy" when `network` has started `max` other devices in the last day; otherwise the
   * start is counted against `network`. A device that started before (turned off and on again)
   * is not counted twice.
   */
  putReminders(
    device: string,
    push: PushTarget,
    notifications: UpcomingNotification[],
    now: number,
    maxDevices: number,
    network?: NetworkLimit,
  ): Promise<PutRemindersResult>;
  /**
   * Removes the device and its list. With `endpoint`, only while the device still pushes there: a
   * push service's "gone" for an old subscription must not remove the one the phone sent since.
   * A device that is gone is nothing to do.
   */
  deleteReminderDevice(device: string, endpoint?: string): Promise<void>;
  /**
   * Marks sent, and returns, at most `limit` notifications not yet sent whose time is at or before
   * `now` and after `now - lateMs`, earliest first. Of any number of overlapping calls, each
   * notification goes to one. What is left waits for the next call.
   */
  claimDueReminders(now: number, lateMs: number, limit: number): Promise<DueReminder[]>;
  /**
   * Drops notifications a day past their time, devices that have not sent a list in 30 days, and
   * device starts a day old.
   */
  pruneReminders(now: number): Promise<PruneCounts>;
}

export function putRemindersOn(
  data: ReminderData,
  device: string,
  push: PushTarget,
  notifications: UpcomingNotification[],
  now: number,
  maxDevices: number,
  network?: NetworkLimit,
): PutRemindersResult {
  const key = deviceKey(device);
  const current = data.reminderDevices[key];
  const taken = Object.entries(data.reminderDevices).filter(([other, row]) => other !== key && row.push.endpoint === push.endpoint);
  if (!current && taken.length === 0) {
    if (Object.keys(data.reminderDevices).length >= maxDevices) return "full";
    if (network) {
      const since = now - DEVICE_STARTS_KEPT_MS;
      const started = data.reminderStarts.filter((start) => start.network === network.key && start.at > since);
      if (!started.some((start) => start.device === device)) {
        if (started.length >= network.max) return "busy";
        data.reminderStarts.push({ network: network.key, device, at: now });
      }
    }
  }
  const before = new Map<string, boolean>();
  for (const [other, row] of taken) {
    for (const n of row.notifications) before.set(notificationKey(n), n.sent);
    delete data.reminderDevices[other];
  }
  for (const n of current?.notifications ?? []) before.set(notificationKey(n), n.sent);
  data.reminderDevices[key] = {
    push,
    updatedAt: now,
    notifications: notifications.map((n) => ({ ...n, sent: before.get(notificationKey(n)) ?? n.at <= now })),
  };
  return "ok";
}

export function claimDueOn(data: ReminderData, now: number, lateMs: number, limit: number): DueReminder[] {
  const candidates: { key: string; row: ReminderDeviceRow; n: StoredNotification }[] = [];
  for (const [key, row] of Object.entries(data.reminderDevices)) {
    for (const n of row.notifications) {
      if (!n.sent && n.at <= now && n.at > now - lateMs) candidates.push({ key, row, n });
    }
  }
  candidates.sort((a, b) => a.n.at - b.n.at || a.key.localeCompare(b.key) || a.n.tag.localeCompare(b.n.tag));
  return candidates.slice(0, limit).map(({ key, row, n }) => {
    n.sent = true;
    return { device: deviceOf(key), push: row.push, at: n.at, title: n.title, body: n.body, tag: n.tag };
  });
}

export function pruneOn(data: ReminderData, now: number): PruneCounts {
  let devices = 0;
  let notifications = 0;
  data.reminderStarts = data.reminderStarts.filter((start) => start.at > now - DEVICE_STARTS_KEPT_MS);
  for (const [key, row] of Object.entries(data.reminderDevices)) {
    if (row.updatedAt <= now - DEVICE_KEPT_MS) {
      delete data.reminderDevices[key];
      devices += 1;
      continue;
    }
    const kept = row.notifications.filter((n) => n.at > now - NOTIFICATION_KEPT_MS);
    notifications += row.notifications.length - kept.length;
    row.notifications = kept;
  }
  return { devices, notifications };
}

export function createReminderStore(exec: <T>(operation: (data: ReminderData) => T) => Promise<T>): ReminderStore {
  return {
    putReminders: (device, push, notifications, now, maxDevices, network) =>
      exec((data) => putRemindersOn(data, device, push, notifications, now, maxDevices, network)),
    deleteReminderDevice: (device, endpoint) =>
      exec((data) => {
        const key = deviceKey(device);
        if (endpoint === undefined || data.reminderDevices[key]?.push.endpoint === endpoint) delete data.reminderDevices[key];
      }),
    claimDueReminders: (now, lateMs, limit) => exec((data) => claimDueOn(data, now, lateMs, limit)),
    pruneReminders: (now) => exec((data) => pruneOn(data, now)),
  };
}
