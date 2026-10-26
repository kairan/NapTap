"use server";

import { cloudBackupEnabled } from "./flag.ts";
import { getStore } from "./server/index.ts";
import { getMailer } from "./server/mailer.ts";
import { currentAccount, endSession, publicOrigin } from "./server/session.ts";
import {
  LINK_REQUEST_WINDOW_MS,
  LOGIN_TOKEN_TTL_MS,
  hashToken,
  newToken,
  normalizeEmail,
} from "./server/tokens.ts";

export type SignInLinkResult =
  | { ok: true }
  | { ok: false; error: "disabled" | "invalid-email" | "unavailable" };

// The answer is the same whether or not the email has an account, or asked a moment ago.
export async function requestSignInLink(email: string): Promise<SignInLinkResult> {
  if (!cloudBackupEnabled()) return { ok: false, error: "disabled" };
  const address = normalizeEmail(email);
  if (!address) return { ok: false, error: "invalid-email" };
  const store = getStore();
  const now = Date.now();
  if (await store.claimLinkRequest(address, now, LINK_REQUEST_WINDOW_MS)) {
    const account = await store.accountForEmail(address);
    const token = newToken();
    const tokenHash = hashToken(token);
    await store.saveLoginToken(account.id, tokenHash, now + LOGIN_TOKEN_TTL_MS);
    const link = `${await publicOrigin()}/api/auth/verify?token=${token}`;
    // No sender, no link: say so instead of reporting a link that does not exist. The claim and
    // the unsent token go too, so the retry the screen asks for really sends.
    let sent = false;
    try {
      sent = await getMailer().sendSignInLink(address, link);
    } finally {
      if (!sent) {
        await store.releaseLinkRequest(address);
        await store.deleteLoginToken(tokenHash);
      }
    }
    if (!sent) return { ok: false, error: "unavailable" };
  }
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
