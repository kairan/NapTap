import type { UpcomingNotification } from "@/naptap/domain/reminders.ts";
import { DEVICE_KEPT_MS, NOTIFICATION_KEPT_MS } from "../limits.ts";

// The reminders' part of the store (ADR 0012): one row per device, keyed by the SHA-256 of its
// secret, holding its push subscription and the list the phone last sent. No account, no log.

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

export type StoredNotification = UpcomingNotification & { sent: boolean };

export type ReminderDeviceRow = { push: PushTarget; updatedAt: number; notifications: StoredNotification[] };

export type ReminderData = {
  /** Keyed by `deviceKey(hash)`: the hash comes from a secret the client chose. */
  reminderDevices: Record<string, ReminderDeviceRow>;
};

export function emptyReminderData(): ReminderData {
  return { reminderDevices: {} };
}

export const deviceKey = (hash: string) => `d:${hash}`;
const deviceOf = (key: string) => key.slice(2);

/** A notification that has come due, claimed for sending: no other run sends it. */
export type DueReminder = { device: string; push: PushTarget; at: number; title: string; body: string; tag: string };

export type PutRemindersResult = "ok" | "full";

export type PruneCounts = { devices: number; notifications: number };

/** A notification is the same one when its tag and its time are. */
export const notificationKey = (n: Pick<UpcomingNotification, "tag" | "at">) => `${n.at}|${n.tag}`;

export interface ReminderStore {
  /**
   * Replaces the device's push subscription and its whole list. A notification already sent that
   * comes again (same tag, same time) stays sent. "full" when the device is new and there are
   * `maxDevices` already: nothing is stored.
   */
  putReminders(
    device: string,
    push: PushTarget,
    notifications: UpcomingNotification[],
    now: number,
    maxDevices: number,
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
  /** Drops notifications a day past their time and devices that have not sent a list in 30 days. */
  pruneReminders(now: number): Promise<PruneCounts>;
}

export function putRemindersOn(
  data: ReminderData,
  device: string,
  push: PushTarget,
  notifications: UpcomingNotification[],
  now: number,
  maxDevices: number,
): PutRemindersResult {
  const key = deviceKey(device);
  const current = data.reminderDevices[key];
  if (!current && Object.keys(data.reminderDevices).length >= maxDevices) return "full";
  const sent = new Set((current?.notifications ?? []).filter((n) => n.sent).map(notificationKey));
  data.reminderDevices[key] = {
    push,
    updatedAt: now,
    notifications: notifications.map((n) => ({ ...n, sent: sent.has(notificationKey(n)) })),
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
    putReminders: (device, push, notifications, now, maxDevices) =>
      exec((data) => putRemindersOn(data, device, push, notifications, now, maxDevices)),
    deleteReminderDevice: (device, endpoint) =>
      exec((data) => {
        const key = deviceKey(device);
        if (endpoint === undefined || data.reminderDevices[key]?.push.endpoint === endpoint) delete data.reminderDevices[key];
      }),
    claimDueReminders: (now, lateMs, limit) => exec((data) => claimDueOn(data, now, lateMs, limit)),
    pruneReminders: (now) => exec((data) => pruneOn(data, now)),
  };
}
