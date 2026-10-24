// The numbers ADR 0002 fixes, in one place for the parser, the store and the tests.
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const MAX_ITEMS_PER_POST = 20;
export const MAX_PENDING_ITEMS = 50;
export const MAX_BODY_BYTES = 256 * 1024;
export const MAX_TEXT_CHARS = 3000;
export const MAX_ACKS_PER_REQUEST = 100;

/** The most POSTs, and the most newly stored items, per account in a sliding hour. */
export const MAX_POSTS_PER_HOUR = 6;
export const MAX_NEW_ITEMS_PER_HOUR = 20;

/** An unacked item lives this long; a tombstone lives this long. */
export const ITEM_TTL_MS = 7 * DAY_MS;
export const TOMBSTONE_TTL_MS = 30 * DAY_MS;

/** How far past "now" an instant may be: a few minutes of clock skew, no more. */
export const CLOCK_SKEW_MS = 5 * 60 * 1000;

/** More items than this in one POST wait for the parent on Conta. */
export const AUTO_APPLY_BATCH_MAX = 10;
