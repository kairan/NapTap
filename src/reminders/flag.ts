// Reminders are optional and off by default (ADR 0012). Build with NEXT_PUBLIC_REMINDERS=1 to
// turn on the service worker, the Lembretes screen, /api/reminders and the sender. With it off,
// NapTap behaves as it did before. They need no account, so they do not hang on the cloud copy.
export function remindersEnabled(): boolean {
  return process.env.NEXT_PUBLIC_REMINDERS === "1";
}
