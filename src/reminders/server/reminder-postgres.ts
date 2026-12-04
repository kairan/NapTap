import { insertRows, placeholders, type SqlExecutor } from "../../server/sql.ts";
import { DEVICE_KEPT_MS, NOTIFICATION_KEPT_MS } from "../limits.ts";
import { notificationKey, type DueReminder, type ReminderStore } from "./reminder-store.ts";

function asInt(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

type DeviceRow = { id: string; endpoint: string; p256dh: string; auth: string };

/** The reminders' tables of migration 005, with the rules of reminder-store.ts. */
export function postgresReminderStore(sql: SqlExecutor): ReminderStore {
  return {
    putReminders: (device, push, notifications, now, maxDevices) =>
      sql.transaction(async (client) => {
        const existing = await client.query("SELECT id FROM reminder_devices WHERE id = $1 FOR UPDATE", [device]);
        if (existing.rows.length === 0) {
          // Two new devices at once can both pass this count: the cap stops a flood, and one or
          // two past it are harmless.
          const counted = await client.query<{ n: unknown }>("SELECT COUNT(*) AS n FROM reminder_devices");
          if (asInt(counted.rows[0]?.n ?? 0) >= maxDevices) return "full";
        }
        await client.query(
          `INSERT INTO reminder_devices (id, endpoint, p256dh, auth, updated_at) VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (id) DO UPDATE SET endpoint = EXCLUDED.endpoint, p256dh = EXCLUDED.p256dh,
             auth = EXCLUDED.auth, updated_at = EXCLUDED.updated_at`,
          [device, push.endpoint, push.p256dh, push.auth, now],
        );
        // DELETE before reading what was sent: it waits for a sender's claim on these rows to
        // commit and then returns them as claimed, where a SELECT first would read them unsent and
        // the list would send them again.
        const gone = await client.query<{ at: unknown; tag: string; sent: boolean }>(
          "DELETE FROM reminder_notifications WHERE device_id = $1 RETURNING at, tag, sent",
          [device],
        );
        const sent = new Set(gone.rows.filter((row) => row.sent).map((row) => notificationKey({ at: asInt(row.at), tag: row.tag })));
        await insertRows(
          client,
          "reminder_notifications",
          ["device_id", "at", "tag", "title", "body", "sent"],
          notifications.map((n) => [device, n.at, n.tag, n.title, n.body, sent.has(notificationKey(n))]),
        );
        return "ok";
      }),
    async deleteReminderDevice(device) {
      await sql.query("DELETE FROM reminder_devices WHERE id = $1", [device]);
    },
    claimDueReminders: (now, lateMs) =>
      sql.transaction(async (client) => {
        // One statement: of two runs at once, the second waits on the rows the first marks, then
        // finds them sent.
        const claimed = await client.query<{ device_id: string; at: unknown; tag: string; title: string; body: string }>(
          `UPDATE reminder_notifications SET sent = TRUE
           WHERE sent = FALSE AND at <= $1 AND at > $2
           RETURNING device_id, at, tag, title, body`,
          [now, now - lateMs],
        );
        if (claimed.rows.length === 0) return [];
        const ids = [...new Set(claimed.rows.map((row) => row.device_id))];
        const devices = await client.query<DeviceRow>(
          `SELECT id, endpoint, p256dh, auth FROM reminder_devices WHERE id IN (${placeholders(1, ids.length)})`,
          ids,
        );
        const byId = new Map(devices.rows.map((row) => [row.id, row]));
        const due: DueReminder[] = [];
        for (const row of claimed.rows) {
          const found = byId.get(row.device_id);
          if (!found) continue;
          const push = { endpoint: found.endpoint, p256dh: found.p256dh, auth: found.auth };
          due.push({ device: row.device_id, push, at: asInt(row.at), title: row.title, body: row.body, tag: row.tag });
        }
        return due.sort((a, b) => a.at - b.at);
      }),
    pruneReminders: (now) =>
      sql.transaction(async (client) => {
        const stale = await client.query<{ id: string }>("SELECT id FROM reminder_devices WHERE updated_at <= $1", [
          now - DEVICE_KEPT_MS,
        ]);
        const ids = stale.rows.map((row) => row.id);
        if (ids.length > 0) {
          const list = placeholders(1, ids.length);
          await client.query(`DELETE FROM reminder_notifications WHERE device_id IN (${list})`, ids);
          await client.query(`DELETE FROM reminder_devices WHERE id IN (${list})`, ids);
        }
        const old = await client.query("DELETE FROM reminder_notifications WHERE at <= $1", [now - NOTIFICATION_KEPT_MS]);
        return { devices: ids.length, notifications: old.rowCount };
      }),
  };
}
