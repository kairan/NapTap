import "server-only";
import { isProduction } from "./environment.ts";
import { appendFile } from "node:fs/promises";
import { LOGIN_TOKEN_TTL_MS, hashToken } from "./tokens.ts";

export interface Mailer {
  /** True when the link was sent (or printed, in development); false when nothing can send it. */
  sendSignInLink(email: string, link: string): Promise<boolean>;
}

const LOGIN_TOKEN_MINUTES = LOGIN_TOKEN_TTL_MS / 60_000;

// The privacy note sits next to the link, on the same site: whoever opens the link has agreed to it
// on the sign-in form, and can read it again from the email.
export function privacyNoteUrl(link: string): string {
  return new URL("/privacidade", link).toString();
}

export function signInEmailText(link: string): string {
  return [
    `Abra esta ligação para entrar no NapTap. É válida durante ${LOGIN_TOKEN_MINUTES} minutos.`,
    "",
    link,
    "",
    "Ao entrar, aceita a nota de privacidade:",
    privacyNoteUrl(link),
    "",
    "Se não pediu este email, ignore-o.",
  ].join("\n");
}

export const SIGN_IN_EMAIL_SUBJECT = "Entrar no NapTap";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
// A stalled connection must not hold the Server Action (and the cooldown) until the platform
// kills the function.
const RESEND_TIMEOUT_MS = 8_000;

// Prints the link in development (and appends it to NAPTAP_BACKUP_OUTBOX_FILE when set,
// for the e2e test). In production it sends nothing and does not log the link, because
// the link is access to the account.
export const consoleMailer: Mailer = {
  async sendSignInLink(email, link) {
    if (isProduction()) {
      console.warn("[naptap] no email sender is configured, so no sign-in link was sent");
      return false;
    }
    // eslint-disable-next-line no-console -- development only: the production branch above returns first
    console.log(`[naptap] sign-in link for ${email}: ${link}`);
    const outbox = process.env.NAPTAP_BACKUP_OUTBOX_FILE;
    if (outbox) await appendFile(outbox, `${email} ${link}\n`);
    return true;
  },
};

// What is logged on a failure is the HTTP status or the error's name, and nothing else: not the
// address, the link, the token or the response body (Resend's error bodies can echo the recipient).
export const resendMailer: Mailer = {
  async sendSignInLink(email, link) {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.NAPTAP_EMAIL_FROM;
    if (!apiKey || !from) return false;
    try {
      const response = await fetch(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          // One link, one email: a repeat of this exact request cannot send it twice.
          "Idempotency-Key": `sign-in-${hashToken(link)}`,
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: SIGN_IN_EMAIL_SUBJECT,
          text: signInEmailText(link),
        }),
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
      });
      if (!response.ok) {
        console.warn(`[naptap] resend rejected the sign-in email (HTTP ${response.status})`);
      }
      return response.ok;
    } catch (error) {
      console.warn(`[naptap] resend request failed (${error instanceof Error ? error.name : "unknown"})`);
      return false;
    }
  },
};

/**
 * Resend when both RESEND_API_KEY and NAPTAP_EMAIL_FROM are set; otherwise the console mailer
 * (development prints the link, production refuses and says so). A key without a sender must
 * not select Resend: it could only fail without a word.
 */
export function getMailer(): Mailer {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NAPTAP_EMAIL_FROM;
  if (key && from) return resendMailer;
  if (key) console.warn("[naptap] RESEND_API_KEY is set but NAPTAP_EMAIL_FROM is not; using the console mailer");
  return consoleMailer;
}
