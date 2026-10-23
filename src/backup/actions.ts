"use server";

import { cloudBackupEnabled } from "./flag.ts";
import { getStore } from "./server/index.ts";
import { consoleMailer } from "./server/mailer.ts";
import { endSession, publicOrigin } from "./server/session.ts";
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
    await store.saveLoginToken(account.id, hashToken(token), now + LOGIN_TOKEN_TTL_MS);
    const link = `${await publicOrigin()}/api/auth/verify?token=${token}`;
    // No sender, no link: say so instead of reporting a link that does not exist.
    if (!(await consoleMailer.sendSignInLink(address, link))) {
      return { ok: false, error: "unavailable" };
    }
  }
  return { ok: true };
}

export async function signOutAction(): Promise<void> {
  if (!cloudBackupEnabled()) return;
  await endSession();
}
