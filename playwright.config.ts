import { defineConfig, devices } from "@playwright/test";
import { portFromEnv } from "./e2e/port.ts";
import { E2E_REMINDERS_ENV } from "./e2e/reminders-stub.ts";

// Not 43123: that is the dev server's port and may already be in use.
// NAPTAP_E2E_PORT and NAPTAP_E2E_CLOUD_PORT let two checkouts run the e2e tests at once: outside CI
// Playwright reuses whatever answers on its port, which would be the other checkout's build.
const PORT = portFromEnv("NAPTAP_E2E_PORT", 43124);
// The cloud copy and the assistant inbox are off in that build, so they share a server with
// both flags on (cloud.spec.ts and inbox.spec.ts).
const CLOUD_PORT = portFromEnv("NAPTAP_E2E_CLOUD_PORT", 43125);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  timeout: 15_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      // screenshots.spec.ts runs on its own config (pnpm run screenshots), against a dev server.
      testIgnore: ["**/cloud.spec.ts", "**/inbox.spec.ts", "**/reminders.spec.ts", "**/screenshots.spec.ts"],
      // The app is phone-first: test at a phone's size.
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "cloud",
      testMatch: ["**/cloud.spec.ts", "**/inbox.spec.ts", "**/reminders.spec.ts"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        baseURL: `http://localhost:${CLOUD_PORT}`,
      },
    },
  ],
  webServer: [
    {
      // CI builds once in `pnpm run check` and sets E2E_REUSE_BUILD; anywhere else the server
      // starts from a fresh build, so a stale .next can never be what the tests ran against.
      command: `${process.env.E2E_REUSE_BUILD ? "" : "pnpm run build && "}pnpm exec next start --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: `mkdir -p .data && rm -f .data/e2e-* && pnpm exec next dev --hostname 0.0.0.0 --port ${CLOUD_PORT}`,
      url: `http://localhost:${CLOUD_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        // `next dev` loads .env.local, but a variable already in the environment wins, even an
        // empty one. Blank what could reach a real database or a real mailbox, so a developer
        // whose .env.local holds production values cannot run these tests against them.
        DATABASE_URL: "",
        DATABASE_URL_UNPOOLED: "",
        RESEND_API_KEY: "",
        NAPTAP_EMAIL_FROM: "",
        CRON_SECRET: "",
        NEXT_PUBLIC_CLOUD_BACKUP: "1",
        NEXT_PUBLIC_ASSISTANT_INBOX: "1",
        ...E2E_REMINDERS_ENV,
        NAPTAP_BACKUP_DEV_FILE: ".data/e2e-backup.json",
        NAPTAP_BACKUP_OUTBOX_FILE: ".data/e2e-outbox.txt",
      },
    },
  ],
});
