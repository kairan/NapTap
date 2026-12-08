import { GRACE_MS } from "@/naptap/domain/reminders.ts";
import { DAY_MS } from "../inbox/limits.ts";

/** Past this many devices a new one is refused; an existing one can still update its list. */
export const MAX_DEVICES = 2_000;
/**
 * How many new devices one network may start in a day (DEVICE_STARTS_KEPT_MS). Without an account,
 * this is what keeps one caller from taking the places under MAX_DEVICES; a family turning
 * reminders on and off on a few phones stays well under it.
 */
export const NEW_DEVICES_PER_NETWORK = 10;
/**
 * A device start is counted, and kept, for a day. The sender's run removes it, so it lives at most
 * a day and 30 minutes (two runs can be 30 minutes apart).
 */
export const DEVICE_STARTS_KEPT_MS = DAY_MS;
/**
 * A notification more than this late is not sent: a reminder an hour late is worse than none. The
 * phone keeps this much of the past in each list it sends, so a list sent after a missed run does
 * not drop what the next run would still send.
 */
export const LATE_MS = GRACE_MS;
/** A notification is removed this long after its time, sent or not. */
export const NOTIFICATION_KEPT_MS = DAY_MS;
/**
 * A device that has not sent a list for this long is removed by the sender's run. The runs are
 * every 15 minutes within a 15 minute window, so two can be 30 minutes apart, and a device lives
 * at most this plus 30 minutes after its phone last opened NapTap (ADR 0012).
 */
export const DEVICE_KEPT_MS = 30 * DAY_MS;
/** A list of 250 notifications at their longest is about 90 KB. */
export const MAX_BODY_BYTES = 128 * 1024;
/** How many due notifications one claim takes, and pushes at once. */
export const SEND_BATCH = 25;
/**
 * A run stops claiming after this, well inside the route's 60 s: a claim is pushed within the push
 * timeout (push.ts), so what a run claimed it has pushed before the function is stopped.
 */
export const SEND_BUDGET_MS = 40_000;
/** How long a push service keeps trying a phone that is off: past that, the reminder is late. */
export const PUSH_TTL_SECONDS = 60 * 60;
