import "server-only";

export interface Mailer {
  /** True when the link was sent (or printed, in development); false when nothing can send it. */
  sendSignInLink(email: string, link: string): Promise<boolean>;
}

// The only sender for now (ADR 0001, open questions). It prints the link in development
// and sends nothing in production, because the link is access to the account.
export const consoleMailer: Mailer = {
  async sendSignInLink(email, link) {
    if (process.env.NODE_ENV === "production") {
      console.warn("[naptap] no email sender is configured, so no sign-in link was sent");
      return false;
    }
    console.log(`[naptap] sign-in link for ${email}: ${link}`);
    return true;
  },
};
