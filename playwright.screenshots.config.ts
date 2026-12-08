import { defineConfig, devices } from "@playwright/test";
import { portFromEnv } from "./e2e/port.ts";
import { E2E_REMINDERS_ENV } from "./e2e/reminders-stub.ts";

// `pnpm run screenshots`: e2e/screenshots.spec.ts against a development server, which serves the
// sample day (`/?sample`) and the /design board. Not part of `pnpm run e2e` or the merge gate:
// it takes pictures for a person (or an agent) to look at, and asserts nothing about them.
// NAPTAP_SCREENSHOTS_PORT lets two checkouts take screenshots at once.
const PORT = portFromEnv("NAPTAP_SCREENSHOTS_PORT", 43126);

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["**/screenshots.spec.ts"],
  outputDir: "./test-results/screenshots-run",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    // The sample day and the frozen clock are local times: pin the zone so two machines agree.
    timezoneId: "Europe/Lisbon",
  },
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { ...E2E_REMINDERS_ENV },
  },
});
