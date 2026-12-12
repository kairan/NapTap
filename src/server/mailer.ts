import "server-only";
import { isProduction } from "./environment.ts";
import { appendFile } from "node:fs/promises";
import { SIGN_IN_CODE_TTL_MS, hashToken } from "./tokens.ts";

export interface Mailer {
  /** True when the email was sent (or printed, in development); false when nothing can send it. */
  sendSignInCode(email: string, code: string, privacyUrl: string, sentAt?: number): Promise<boolean>;
}

const SIGN_IN_CODE_MINUTES = SIGN_IN_CODE_TTL_MS / 60_000;

export function signInEmailSubject(code: string): string {
  return `${code} é o seu código NapTap`;
}

export function signInEmailText(code: string, privacyUrl: string): string {
  return [
    `O seu código para entrar no NapTap. É válido durante ${SIGN_IN_CODE_MINUTES} minutos.`,
    "",
    code,
    "",
    "Escreva este código no NapTap.",
    "",
    "Ao entrar, aceita a nota de privacidade:",
    privacyUrl,
    "",
    "Se não pediu este email, ignore-o.",
  ].join("\n");
}

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
// A stalled connection must not hold the Server Action (and the cooldown) until the platform
// kills the function.
const RESEND_TIMEOUT_MS = 8_000;

// Prints the code in development (and appends it to NAPTAP_BACKUP_OUTBOX_FILE when set,
// for the e2e test). In production it sends nothing and does not log the code, because
// the code is access to the account.
export const consoleMailer: Mailer = {
  async sendSignInCode(email, code) {
    if (isProduction()) {
      console.warn("[naptap] no email sender is configured, so no sign-in code was sent");
      return false;
    }
    // eslint-disable-next-line no-console -- development only: the production branch above returns first
    console.log(`[naptap] sign-in code for ${email}: ${code}`);
    const outbox = process.env.NAPTAP_BACKUP_OUTBOX_FILE;
    if (outbox) await appendFile(outbox, `${email} ${code}\n`);
    return true;
  },
};

// What is logged on a failure is the HTTP status or the error's name, and nothing else: not the
// address, the code or the response body (Resend's error bodies can echo the recipient).
export const resendMailer: Mailer = {
  async sendSignInCode(email, code, privacyUrl, sentAt = Date.now()) {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.NAPTAP_EMAIL_FROM;
    if (!apiKey || !from) return false;
    try {
      const response = await fetch(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          // Distinct per send so two separate requests that happen to draw the same 6-digit code
          // within Resend's 24-hour window are both delivered.
          "Idempotency-Key": `sign-in-${hashToken(`${email}:${code}:${sentAt}`)}`,
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: signInEmailSubject(code),
          text: signInEmailText(code, privacyUrl),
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
 * (development prints the code, production refuses and says so). A key without a sender must
 * not select Resend: it could only fail without a word.
 */
export function getMailer(): Mailer {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NAPTAP_EMAIL_FROM;
  if (key && from) return resendMailer;
  if (key) console.warn("[naptap] RESEND_API_KEY is set but NAPTAP_EMAIL_FROM is not; using the console mailer");
  return consoleMailer;
}
