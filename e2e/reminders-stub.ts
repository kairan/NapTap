// Local test-only dummy VAPID public key (65 bytes, 87 base64url chars) for Playwright runs with
// NEXT_PUBLIC_REMINDERS=1. Never used for real Web Push delivery.
export const E2E_VAPID_PUBLIC_KEY = Buffer.alloc(65, 4).toString("base64url");

export const E2E_REMINDERS_ENV = {
  NEXT_PUBLIC_REMINDERS: "1",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: E2E_VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY: "e2e-test-only-private-key",
  VAPID_SUBJECT: "mailto:e2e@example.com",
} as const;
