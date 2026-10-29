import { createHash, randomBytes } from "node:crypto";
import { isStorableText } from "../../lib/storable-text.ts";

export const LOGIN_TOKEN_TTL_MS = 15 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const LINK_REQUEST_WINDOW_MS = 30 * 1000;

/**
 * How many sign-in emails the endpoint will start. Every request that passes validation counts,
 * whatever it was for, so the answer never depends on the address. Per network: a household or
 * a mobile carrier's shared address may be many parents, hence not too few. App-wide: kept under
 * the sending plan's own quota, so a flood stops here and not at Resend. Raise them with the plan.
 */
export const SIGN_IN_LIMITS = { ipWindowMs: 60 * 60 * 1000, ipMax: 10, hourMax: 30, dayMax: 100 };

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !isStorableText(email)) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
