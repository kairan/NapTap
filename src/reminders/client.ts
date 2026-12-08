import type { UpcomingNotification } from "@/naptap/domain/reminders.ts";

/** "busy": this network turned reminders on on too many phones today; tomorrow it can again. */
export type ListAnswer = "ok" | "unavailable" | "full" | "busy" | "failed";

/** PUT /api/reminders: this device's subscription and its whole list. */
export async function putReminderList(
  secret: string,
  push: PushSubscriptionJSON,
  notifications: UpcomingNotification[],
): Promise<ListAnswer> {
  try {
    const response = await fetch("/api/reminders", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({ push, notifications }),
    });
    if (response.ok) return "ok";
    if (response.status === 429) return "busy";
    if (response.status === 503) {
      const body: unknown = await response.json().catch(() => null);
      return typeof body === "object" && body !== null && (body as { reason?: unknown }).reason === "full"
        ? "full"
        : "unavailable";
    }
    return "failed";
  } catch {
    return "failed";
  }
}

/** DELETE /api/reminders. True once the server has forgotten the device (or never knew it). */
export async function deleteReminderDevice(secret: string): Promise<boolean> {
  try {
    const response = await fetch("/api/reminders", { method: "DELETE", headers: { Authorization: `Bearer ${secret}` } });
    return response.ok;
  } catch {
    return false;
  }
}
