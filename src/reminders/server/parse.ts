import {
  GRACE_MS,
  HORIZON_MS,
  MAX_BODY,
  MAX_NOTIFICATIONS,
  MAX_TITLE,
  type UpcomingNotification,
} from "@/naptap/domain/reminders.ts";
import { allTextStorable } from "../../server/storable-text.ts";
import { DAY_MS } from "../../inbox/limits.ts";
import type { PushTarget } from "./reminder-store.ts";

// The server posts to the endpoint a client gives, so an endpoint anywhere but a browser's push
// service would make it call an address of the client's choosing (ADR 0012, Constraints).
const PUSH_HOSTS = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"];
const PUSH_HOST_SUFFIXES = [".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"];

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1_000) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.includes(host) || PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

const KEY = /^[A-Za-z0-9_-]+={0,2}$/;

/** The phone's device secret: 32 random bytes in base64url. */
export const DEVICE_SECRET = /^[A-Za-z0-9_-]{43}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function chars(text: string): number {
  return [...text].length;
}

/** `PushSubscription.toJSON()`, as the phone sends it. */
function parsePush(value: unknown): PushTarget | null {
  if (!isRecord(value) || !isPushEndpoint(value.endpoint) || !isRecord(value.keys)) return null;
  const { p256dh, auth } = value.keys;
  if (typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (!KEY.test(p256dh) || !KEY.test(auth) || p256dh.length > 200 || auth.length > 100) return null;
  return { endpoint: value.endpoint, p256dh, auth };
}

function parseNotification(value: unknown, now: number): UpcomingNotification | null {
  if (!isRecord(value)) return null;
  const { at, title, body, tag } = value;
  // A day past the phone's own window either way: a phone clock a little off is still a phone.
  if (typeof at !== "number" || !Number.isSafeInteger(at)) return null;
  if (at < now - GRACE_MS - DAY_MS || at > now + HORIZON_MS + DAY_MS) return null;
  if (typeof title !== "string" || chars(title) < 1 || chars(title) > MAX_TITLE) return null;
  if (typeof body !== "string" || chars(body) > MAX_BODY) return null;
  if (typeof tag !== "string" || chars(tag) < 1 || chars(tag) > 120) return null;
  return { at, title, body, tag };
}

export type PutBody = { push: PushTarget; notifications: UpcomingNotification[] };

/** The body of PUT /api/reminders, or null: anything it cannot hold is refused, never fitted. */
export function parsePutBody(text: string, now: number): PutBody | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value) || !allTextStorable(value)) return null;
  const push = parsePush(value.push);
  if (!push || !Array.isArray(value.notifications) || value.notifications.length > MAX_NOTIFICATIONS) return null;
  const notifications: UpcomingNotification[] = [];
  const seen = new Set<string>();
  for (const item of value.notifications) {
    const notification = parseNotification(item, now);
    if (!notification) return null;
    const key = `${notification.at}|${notification.tag}`;
    if (seen.has(key)) return null;
    seen.add(key);
    notifications.push(notification);
  }
  return { push, notifications };
}
