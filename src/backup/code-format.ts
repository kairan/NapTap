// Client-safe sign-in code constants and format parser. Re-exported by server/tokens.ts so the
// client form, privacy note, and server share one source of truth without pulling node:crypto
// into client bundles.
export const SIGN_IN_CODE_LENGTH = 6;
export const SIGN_IN_CODE_TTL_MS = 15 * 60 * 1000;
/** Wrong guesses allowed on an account's active code before locking code sign-in. */
export const SIGN_IN_CODE_MAX_ATTEMPTS = 5;
/** How long code sign-in and new code requests stay locked after hitting the guess cap. */
export const SIGN_IN_CODE_LOCKOUT_MS = 5 * 60 * 1000;
export const SIGN_IN_CODE_LOCKOUT_MINUTES = SIGN_IN_CODE_LOCKOUT_MS / 60_000;

/** Form parser for the 6-digit code: ignores spaces and hyphens, refuses anything else. */
export function normalizeSignInCode(value: string): string | null {
  const compact = value.replace(/[\s-]+/g, "");
  return new RegExp(`^\\d{${SIGN_IN_CODE_LENGTH}}$`).test(compact) ? compact : null;
}
