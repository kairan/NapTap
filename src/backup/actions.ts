"use server";

import type { SignInOutcome } from "@/alerts/outcomes";
import { recordOutcome } from "@/alerts/record";
import { CONSENT_VERSION } from "./consent.ts";
import { cloudBackupEnabled } from "./flag.ts";
import { getStore } from "../server/index.ts";
import { getMailer } from "../server/mailer.ts";
import { currentAccount, endSession, installSessionCookie, publicOrigin, requestIpBucket } from "../server/session.ts";
import { signInIpKey } from "../server/store.ts";
import {
  CODE_REQUEST_WINDOW_MS,
  SESSION_TTL_MS,
  SIGN_IN_CODE_LOCKOUT_MS,
  SIGN_IN_CODE_MAX_ATTEMPTS,
  SIGN_IN_CODE_TTL_MS,
  SIGN_IN_LIMITS,
  SIGN_IN_VERIFY_LIMITS,
  hashSignInCode,
  hashToken,
  newSignInCode,
  newToken,
  normalizeEmail,
  normalizeSignInCode,
} from "../server/tokens.ts";

export type SignInCodeResult =
  | { ok: true }
  | { ok: false; error: "disabled" | "invalid-email" | "unavailable" | "rate-limited" | "locked" | "consent-required" };

export type VerifySignInCodeResult =
  | { ok: true }
  | { ok: false; error: "disabled" | "invalid-code" | "locked" | "rate-limited" | "code-spent" | "unavailable" };

// The answer is the same whether or not the email has an account, or asked a moment ago. That
// includes "rate-limited": it depends on the caller's network and the app's send count, never on
// the address, so the limit is checked before the address's own cooldown and every valid request
// counts, whether or not it sends. The one exception is "locked", which only applies while an
// account is already inside a 5-minute wrong-code lockout (which verify already reports): answering
// "locked" here avoids telling the parent a new code was emailed when none was.
//
// `consentVersion` is the privacy note the form showed and the parent ticked. Anything but the
// current version is refused before the address is looked at, the budget is spent or anything is
// stored: no consent, no account. It goes with the code and reaches the account only when the
// code is used, so someone else typing an address records nothing for its owner. The account row
// made below for an address that never uses its code has no consent, and the daily cleanup
// removes it (cleanupExpired), so a stranger's typing does not keep the address for good.
async function sendSignInCode(email: string, consentVersion: string): Promise<SignInOutcome> {
  if (consentVersion !== CONSENT_VERSION) return "consent-required";
  const address = normalizeEmail(email);
  if (!address) return "invalid-email";
  // Checked first, so a deploy without its public URL burns nobody's cooldown and stores no code.
  const origin = await publicOrigin();
  if (!origin) {
    console.warn(
      "[naptap] NAPTAP_PUBLIC_URL is required in production (on a Vercel Preview, a *.vercel.app VERCEL_BRANCH_URL will do), so no sign-in code was sent",
    );
    return "no-public-url";
  }
  const store = getStore();
  const now = Date.now();
  const ipKey = signInIpKey(await requestIpBucket());
  const verdict = await store.claimSignInAttempt(ipKey, now, SIGN_IN_LIMITS);
  if (verdict !== "ok") {
    // The per-network refusal is the caller's own doing; the app-wide one is the operator's cue.
    if (verdict === "global") console.warn("[naptap] sign-in email cap reached, so no sign-in code was sent");
    return verdict === "global" ? "cap-reached" : "ip-limit";
  }
  if (await store.isLoginCodeLocked(address, now)) return "locked";
  if (!(await store.claimCodeRequest(address, now, CODE_REQUEST_WINDOW_MS))) return "cooldown";
  // From here to the send, anything that fails (the database, the mailer) must free the claim,
  // or the retry the screen asks for would answer "sent" for a mail that never left.
  let codeHash: string | null = null;
  let sent = false;
  try {
    const account = await store.accountForEmail(address);
    const code = newSignInCode();
    codeHash = hashSignInCode(account.id, code);
    await store.saveSignInCode(account.id, codeHash, now + SIGN_IN_CODE_TTL_MS, consentVersion);
    const privacyUrl = `${origin}/privacidade`;
    // No sender, no code: say so instead of reporting a code that does not exist.
    sent = await getMailer().sendSignInCode(address, code, privacyUrl, now);
    if (sent) {
      // Only after the new email goes out: a failed send keeps whatever code the parent already has.
      await store.deleteOtherSignInCodes(account.id, codeHash).catch(() => undefined);
    }
  } finally {
    if (!sent) {
      // Best effort: the error that got us here is the one worth reporting. No mail left, so
      // the slot goes back too: a mailer that is down must not lock parents out of retrying.
      await store.releaseCodeRequest(address).catch(() => undefined);
      await store.releaseSignInAttempt(ipKey, now).catch(() => undefined);
      if (codeHash) await store.deleteSignInCode(codeHash).catch(() => undefined);
    }
  }
  return sent ? "sent" : "send-failed";
}

function answerFor(outcome: SignInOutcome): SignInCodeResult {
  switch (outcome) {
    case "sent":
    case "cooldown":
      return { ok: true };
    case "locked":
    case "invalid-email":
    case "consent-required":
      return { ok: false, error: outcome };
    case "ip-limit":
    case "cap-reached":
      return { ok: false, error: "rate-limited" };
    case "no-public-url":
    case "send-failed":
    case "error":
      return { ok: false, error: "unavailable" };
  }
}

export async function requestSignInCode(email: string, consentVersion: string): Promise<SignInCodeResult> {
  if (!cloudBackupEnabled()) return { ok: false, error: "disabled" };
  // A throw (the database) is counted as "error" and still reaches the screen as a failed call.
  let outcome: SignInOutcome = "error";
  try {
    outcome = await sendSignInCode(email, consentVersion);
  } finally {
    await recordOutcome("signin.request", outcome);
  }
  return answerFor(outcome);
}

export async function verifySignInCode(email: string, code: string): Promise<VerifySignInCodeResult> {
  if (!cloudBackupEnabled()) return { ok: false, error: "disabled" };
  const address = normalizeEmail(email);
  const normalizedCode = normalizeSignInCode(code);
  if (!address || !normalizedCode) {
    await recordOutcome("signin.verify", "code-failed");
    return { ok: false, error: "invalid-code" };
  }
  const store = getStore();
  const now = Date.now();
  const sessionToken = newToken();
  let consumed;
  try {
    const ipKey = signInIpKey(await requestIpBucket());
    if (!(await store.claimVerifyAttempt(ipKey, now, SIGN_IN_VERIFY_LIMITS))) {
      await recordOutcome("signin.verify", "ip-limit");
      return { ok: false, error: "rate-limited" };
    }
    // Code consumption, consent write, and session creation share one transaction, so a database
    // error never spends the code without starting the session.
    consumed = await store.consumeLoginCode(
      address,
      normalizedCode,
      now,
      SIGN_IN_CODE_MAX_ATTEMPTS,
      SIGN_IN_CODE_LOCKOUT_MS,
      { tokenHash: hashToken(sessionToken), expiresAt: now + SESSION_TTL_MS },
    );
  } catch (error) {
    console.error("[naptap] sign-in code failed", error instanceof Error ? error.message : error);
    await recordOutcome("signin.verify", "db-error");
    return { ok: false, error: "unavailable" };
  }
  if (consumed.kind === "locked") {
    await recordOutcome("signin.verify", "code-locked");
    return { ok: false, error: "locked" };
  }
  if (consumed.kind === "invalid") {
    await recordOutcome("signin.verify", "code-failed");
    return { ok: false, error: "invalid-code" };
  }
  try {
    await installSessionCookie(sessionToken, store);
  } catch (error) {
    console.error("[naptap] sign-in cookie failed after the code was used", error instanceof Error ? error.message : error);
    await recordOutcome("signin.verify", "session-error");
    return { ok: false, error: "code-spent" };
  }
  await recordOutcome("signin.verify", "signed-in");
  return { ok: true };
}

export async function signOutAction(): Promise<void> {
  if (!cloudBackupEnabled()) return;
  await endSession();
}

// A Server Action is a public endpoint: it checks the session itself. The account and its
// cloud copy go; the log on the phone stays (ADR 0001, section 7).
export async function deleteAccountAction(): Promise<{ ok: boolean }> {
  if (!cloudBackupEnabled()) return { ok: false };
  const account = await currentAccount();
  // No session means there is no account here to delete (already deleted elsewhere, or the
  // session ran out): the same end state, so the phone just refreshes.
  if (!account) return { ok: true };
  await getStore().deleteAccount(account.id);
  // The account and its sessions are gone; failing to clear the cookie must not look like
  // a failed delete.
  await endSession().catch(() => undefined);
  return { ok: true };
}
