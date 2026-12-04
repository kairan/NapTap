import "server-only";
import webpush from "web-push";
import { PUSH_TTL_SECONDS } from "../limits.ts";
import type { DueReminder, PushTarget } from "./reminder-store.ts";

export type Vapid = { publicKey: string; privateKey: string; subject: string };

/**
 * The VAPID keys the push services check our sends against, or null when one is missing: the
 * sender then sends nothing and PUT answers 503, in development as in production, because a
 * stand-in key would be refused by every push service anyway.
 */
export function vapidFromEnv(): Vapid | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject || !/^(mailto:|https:\/\/)/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

export type PushResult = "sent" | "gone" | "failed";

/** What the service worker reads (public/sw.js). */
export function pushPayload(reminder: Pick<DueReminder, "title" | "body" | "tag" | "at">): string {
  return JSON.stringify({ title: reminder.title, body: reminder.body, tag: reminder.tag, at: reminder.at });
}

export type SendPush = (push: PushTarget, payload: string, vapid: Vapid) => Promise<PushResult>;

/** One push. 404 and 410 mean the subscription is gone for good; anything else is one failure. */
export const sendPush: SendPush = async (push, payload, vapid) => {
  try {
    await webpush.sendNotification({ endpoint: push.endpoint, keys: { p256dh: push.p256dh, auth: push.auth } }, payload, {
      vapidDetails: vapid,
      TTL: PUSH_TTL_SECONDS,
      urgency: "high",
      timeout: 10_000,
    });
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
};
