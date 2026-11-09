"use server";

import type { SignInOutcome } from "@/alerts/outcomes";
import { recordOutcome } from "@/alerts/record";
import { CONSENT_VERSION } from "./consent.ts";
import { cloudBackupEnabled } from "./flag.ts";
import { getStore } from "../server/index.ts";
import { getMailer } from "../server/mailer.ts";
import { currentAccount, endSession, publicOrigin, requestIpBucket } from "../server/session.ts";
import { signInIpKey } from "../server/store.ts";
import {
  LINK_REQUEST_WINDOW_MS,
  LOGIN_TOKEN_TTL_MS,
  SIGN_IN_LIMITS,
  hashToken,
  newToken,
  normalizeEmail,
} from "../server/tokens.ts";

export type SignInLinkResult =
  | { ok: true }
  | { ok: false; error: "disabled" | "invalid-email" | "unavailable" | "rate-limited" | "consent-required" };

// The answer is the same whether or not the email has an account, or asked a moment ago. That
// includes "rate-limited": it depends on the caller's network and the app's send count, never on
// the address, so the limit is checked before the address's own cooldown and every valid request
// counts, whether or not it sends.
//
// `consentVersion` is the privacy note the form showed and the parent ticked. Anything but the
// current version is refused before the address is looked at, the budget is spent or anything is
// stored: no consent, no account. It goes with the link and reaches the account only when the
// link is used, so someone else typing an address records nothing for its owner. The account row
// made below for an address that never opens its link has no consent, and the daily cleanup
// removes it (cleanupExpired), so a stranger's typing does not keep the address for good.
async function sendSignInLink(email: string, consentVersion: string): Promise<SignInOutcome> {
  if (consentVersion !== CONSENT_VERSION) return "consent-required";
  const address = normalizeEmail(email);
  if (!address) return "invalid-email";
  // Checked first, so a deploy without its public URL burns nobody's cooldown and stores no token.
  const origin = await publicOrigin();
  if (!origin) {
    console.warn(
      "[naptap] NAPTAP_PUBLIC_URL is required in production (on a Vercel Preview, a *.vercel.app VERCEL_BRANCH_URL will do), so no sign-in link was sent",
    );
    return "no-public-url";
  }
  const store = getStore();
  const now = Date.now();
  const ipKey = signInIpKey(await requestIpBucket());
  const verdict = await store.claimSignInAttempt(ipKey, now, SIGN_IN_LIMITS);
  if (verdict !== "ok") {
    // The per-network refusal is the caller's own doing; the app-wide one is the operator's cue.
    if (verdict === "global") console.warn("[naptap] sign-in email cap reached, so no sign-in link was sent");
    return verdict === "global" ? "cap-reached" : "ip-limit";
  }
  if (!(await store.claimLinkRequest(address, now, LINK_REQUEST_WINDOW_MS))) return "cooldown";
  // From here to the send, anything that fails (the database, the mailer) must free the claim,
  // or the retry the screen asks for would answer "sent" for a mail that never left.
  let tokenHash: string | null = null;
  let sent = false;
  try {
    const account = await store.accountForEmail(address);
    const token = newToken();
    tokenHash = hashToken(token);
    await store.saveLoginToken(account.id, tokenHash, now + LOGIN_TOKEN_TTL_MS, consentVersion);
    const link = `${origin}/sign-in?token=${token}`;
    // No sender, no link: say so instead of reporting a link that does not exist.
    sent = await getMailer().sendSignInLink(address, link);
  } finally {
    if (!sent) {
      // Best effort: the error that got us here is the one worth reporting. No mail left, so
      // the slot goes back too: a mailer that is down must not lock parents out of retrying.
      await store.releaseLinkRequest(address).catch(() => undefined);
      await store.releaseSignInAttempt(ipKey, now).catch(() => undefined);
      if (tokenHash) await store.deleteLoginToken(tokenHash).catch(() => undefined);
    }
  }
  return sent ? "sent" : "send-failed";
}

function answerFor(outcome: SignInOutcome): SignInLinkResult {
  switch (outcome) {
    case "sent":
    case "cooldown":
      return { ok: true };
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

export async function requestSignInLink(email: string, consentVersion: string): Promise<SignInLinkResult> {
  if (!cloudBackupEnabled()) return { ok: false, error: "disabled" };
  // A throw (the database) is counted as "error" and still reaches the screen as a failed call.
  let outcome: SignInOutcome = "error";
  try {
    outcome = await sendSignInLink(email, consentVersion);
  } finally {
    await recordOutcome("signin.request", outcome);
  }
  return answerFor(outcome);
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
