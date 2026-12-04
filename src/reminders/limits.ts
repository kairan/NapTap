import { DAY_MS, HOUR_MS } from "../inbox/limits.ts";

/** Past this many devices a new one is refused; an existing one can still update its list. */
export const MAX_DEVICES = 2_000;
/** A notification more than this late is not sent: a reminder two runs late is worse than none. */
export const LATE_MS = HOUR_MS;
/** A notification is removed this long after its time, sent or not. */
export const NOTIFICATION_KEPT_MS = DAY_MS;
/**
 * A device that has not sent a list for this long is removed by the sender's run. The sender runs
 * every 15 minutes, so a device lives at most this plus 15 minutes after its phone last opened
 * NapTap (ADR 0012).
 */
export const DEVICE_KEPT_MS = 30 * DAY_MS;
/** A list of 250 notifications at their longest is about 90 KB. */
export const MAX_BODY_BYTES = 128 * 1024;
/** How long a push service keeps trying a phone that is off: past that, the reminder is late. */
export const PUSH_TTL_SECONDS = 60 * 60;
