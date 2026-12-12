import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import {
  SIGN_IN_CODE_LENGTH,
  SIGN_IN_CODE_LOCKOUT_MS,
  SIGN_IN_CODE_MAX_ATTEMPTS,
  SIGN_IN_CODE_TTL_MS,
  normalizeSignInCode,
} from "../backup/code-format.ts";
import { isProduction } from "./environment.ts";
import { isStorableText } from "./storable-text.ts";

export {
  SIGN_IN_CODE_LENGTH,
  SIGN_IN_CODE_LOCKOUT_MS,
  SIGN_IN_CODE_MAX_ATTEMPTS,
  SIGN_IN_CODE_TTL_MS,
  normalizeSignInCode,
};

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const CODE_REQUEST_WINDOW_MS = 30 * 1000;

/**
 * How many sign-in emails the endpoint will start. Every request that passes validation counts,
 * whatever it was for, so the answer never depends on the address. Per network: a household or
 * a mobile carrier's shared address may be many parents, hence not too few. App-wide: kept under
 * the sending plan's own quota, so a flood stops here and not at Resend. Raise them with the plan.
 */
export const SIGN_IN_LIMITS = { ipWindowMs: 60 * 60 * 1000, ipMax: 10, hourMax: 30, dayMax: 100 };

/**
 * Per-network cap on code verification attempts. Generous enough for a household or mobile carrier
 * NAT (and multiple 5-try rounds), tight enough that one network cannot lock out or probe many
 * accounts or flood row locks.
 */
export const SIGN_IN_VERIFY_LIMITS = { ipWindowMs: 60 * 60 * 1000, ipMax: 30 };

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function newSignInCode(): string {
  return String(randomInt(0, 10 ** SIGN_IN_CODE_LENGTH)).padStart(SIGN_IN_CODE_LENGTH, "0");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

let warnedNoPepper = false;

/**
 * Bound to the account id so a code can only ever open the email that asked for it. Uses
 * HMAC-SHA256 when NAPTAP_CODE_PEPPER is configured so a database read alone cannot brute-force
 * the 6-digit code space offline. Rotating the pepper invalidates currently live codes (at most
 * 15 minutes' worth).
 */
export function hashSignInCode(accountId: string, code: string, pepper?: string): string {
  const effectivePepper = pepper ?? process.env.NAPTAP_CODE_PEPPER;
  if (pepper === undefined && !effectivePepper && isProduction() && !warnedNoPepper) {
    warnedNoPepper = true;
    console.warn("[naptap] NAPTAP_CODE_PEPPER is not set; sign-in code hashes are unpeppered");
  }
  const payload = `code:${accountId}:${code}`;
  return effectivePepper
    ? createHmac("sha256", effectivePepper).update(payload).digest("hex")
    : createHash("sha256").update(payload).digest("hex");
}

export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !isStorableText(email)) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
