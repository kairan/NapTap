import { expect, test as base } from "@playwright/test";
import { E2E_VAPID_PUBLIC_KEY } from "./reminders-stub.ts";

// Reminders (ADR 0012) on the dev server with NEXT_PUBLIC_REMINDERS=1: verifies the Hoje header
// bell, due reminder card, orb badges, Lembretes page, PUT /api/reminders upload, and dismissal
// surviving a reload with zero console or page errors.
const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console: ${message.text()}`);
      });
      await use(errors);
      expect(errors, "no page or console errors").toEqual([]);
    },
    { auto: true },
  ],
});

test.use({ extraHTTPHeaders: { "x-forwarded-for": `203.0.113.${1 + Math.floor(Math.random() * 250)}` } });

const LOG_KEY = "naptap.log.v1";
const DEVICE_KEY = "naptap.reminders.device.v1";
const DEVICE_SECRET = "A".repeat(43);

test("due reminder card and orb badges render with zero errors, upload to /api/reminders, and dismiss survives reload", async ({
  page,
}) => {
  const now = Date.now();
  const sleepStart = new Date(now - 90 * 60_000).toISOString();
  const sleepEnd = new Date(now - 45 * 60_000).toISOString();
  const since = new Date(now - 10 * 60_000).toISOString();

  await page.addInitScript(
    ({ logKey, deviceKey, deviceSecret, vapidKey, entryStart, entryEnd, addedAt }) => {
      // Stub browser Web Push APIs so the phone starts in status "on" without a real push service.
      const base64 = vapidKey.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(vapidKey.length / 4) * 4, "=");
      const raw = atob(base64);
      const keyBytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) keyBytes[i] = raw.charCodeAt(i);
      const fakeSub = {
        options: { userVisibleOnly: true, applicationServerKey: keyBytes.buffer },
        toJSON: () => ({
          endpoint: "https://fcm.googleapis.com/fcm/send/e2e-reminders-test",
          keys: { p256dh: "B" + "A".repeat(86), auth: "A".repeat(22) },
        }),
        unsubscribe: async () => true,
      };
      const fakeReg = {
        pushManager: {
          getSubscription: async () => fakeSub,
          subscribe: async () => fakeSub,
        },
      };
      Object.defineProperty(Notification, "permission", { get: () => "granted", configurable: true });
      Object.defineProperty(navigator, "serviceWorker", {
        value: {
          register: async () => fakeReg,
          ready: Promise.resolve(fakeReg),
        },
        configurable: true,
      });

      if (sessionStorage.getItem("reminders-seeded")) return;
      sessionStorage.setItem("reminders-seeded", "1");
      // Pick a daily time 3h ahead on the browser's clock so it is always armed at any hour of day.
      const ahead = new Date(Date.now() + 3 * 60 * 60_000);
      const armedTime = `${String(ahead.getHours()).padStart(2, "0")}:${String(ahead.getMinutes()).padStart(2, "0")}`;
      localStorage.setItem(deviceKey, deviceSecret);
      localStorage.setItem(
        logKey,
        JSON.stringify({
          version: 1,
          locale: "pt",
          skyTheme: "auto",
          baby: { name: "Isaac", birthDate: null },
          routine: [],
          eventTypes: [],
          reminders: [
            { target: { kind: "sleep" }, afterMs: 30 * 60_000, times: [] },
            { target: { kind: "diaper" }, times: [armedTime], since: { [armedTime]: addedAt } },
          ],
          entries: [{ id: "s1", kind: "sleep", startedAt: entryStart, endedAt: entryEnd, note: "" }],
        }),
      );
    },
    {
      logKey: LOG_KEY,
      deviceKey: DEVICE_KEY,
      deviceSecret: DEVICE_SECRET,
      vapidKey: E2E_VAPID_PUBLIC_KEY,
      entryStart: sleepStart,
      entryEnd: sleepEnd,
      addedAt: since,
    },
  );

  const uploadResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/reminders") && response.request().method() === "PUT",
  );

  await page.goto("/");

  // Header bell, due card, and orb badges (sleep due, diaper armed).
  const bell = page.getByTestId("naptap-reminders-open");
  await expect(bell).toBeVisible();
  const dueCard = page.getByTestId("naptap-due-reminders");
  await expect(dueCard).toBeVisible();
  await expect(dueCard).toContainText("Sono");
  await expect(page.getByTestId("sky-orb-sleep")).toHaveAttribute("data-reminded", "due");
  await expect(page.getByTestId("sky-orb-diaper")).toHaveAttribute("data-reminded", "armed");

  // Background upload to /api/reminders succeeds.
  expect((await uploadResponse).status()).toBe(200);

  // Header bell opens Lembretes with status on, and Back returns to Hoje.
  await bell.click();
  await expect(page.getByTestId("naptap-reminders-status")).toBeVisible();
  await expect(page.getByRole("button", { name: "Desligar notificações" })).toBeVisible();
  await page.locator('[data-action="back"]').click();
  await expect(dueCard).toBeVisible();

  // Dismissing hides the card while keeping the orb red, and survives a reload.
  await dueCard.locator('[data-action="dismiss-reminder"]').click();
  await expect(dueCard).toHaveCount(0);
  await expect(page.getByTestId("sky-orb-sleep")).toHaveAttribute("data-reminded", "due");

  await page.reload();
  await expect(page.getByTestId("sky-orb-sleep")).toHaveAttribute("data-reminded", "due");
  await expect(dueCard).toHaveCount(0);
});
