import "server-only";
import { appendFile } from "node:fs/promises";
import { LOGIN_TOKEN_TTL_MS } from "./tokens.ts";

export interface Mailer {
  /** True when the link was sent (or printed, in development); false when nothing can send it. */
  sendSignInLink(email: string, link: string): Promise<boolean>;
}

const LOGIN_TOKEN_MINUTES = LOGIN_TOKEN_TTL_MS / 60_000;

export function signInEmailText(link: string): string {
  return [
    `Clique neste link para entrar no NapTap. É válido durante ${LOGIN_TOKEN_MINUTES} minutos.`,
    "",
    link,
    "",
    "Se não pediu este email, ignore-o.",
  ].join("\n");
}

export const SIGN_IN_EMAIL_SUBJECT = "Entrar no NapTap";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";

// Prints the link in development (and appends it to NAPTAP_BACKUP_OUTBOX_FILE when set,
// for the e2e test). In production it sends nothing and does not log the link, because
// the link is access to the account.
export const consoleMailer: Mailer = {
  async sendSignInLink(email, link) {
    if (process.env.NODE_ENV === "production") {
      console.warn("[naptap] no email sender is configured, so no sign-in link was sent");
      return false;
    }
    console.log(`[naptap] sign-in link for ${email}: ${link}`);
    const outbox = process.env.NAPTAP_BACKUP_OUTBOX_FILE;
    if (outbox) await appendFile(outbox, `${email} ${link}\n`);
    return true;
  },
};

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
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: SIGN_IN_EMAIL_SUBJECT,
          text: signInEmailText(link),
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  },
};

/** Resend when RESEND_API_KEY is set; otherwise the console mailer (dev print / prod refuse). */
export function getMailer(): Mailer {
  return process.env.RESEND_API_KEY ? resendMailer : consoleMailer;
}
