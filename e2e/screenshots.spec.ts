import { expect, test, type Page } from "@playwright/test";
import { E2E_VAPID_PUBLIC_KEY } from "./reminders-stub.ts";

// `pnpm run screenshots` (playwright.screenshots.config.ts): every screen, in every sky, at a
// phone's size, written to test-results/screenshots/<sky>-<screen>.png. It checks nothing by
// itself. It is how a UI change is looked at before it ships (AGENTS.md, Gates): run it before
// and after the change, read the images, and attach the ones that changed to the PR. Narrow it
// with --grep, e.g. `pnpm run screenshots --grep night`.
//
// The clock is frozen and motion is reduced, so two runs of the same code give the same pixels.
// The log is the Isaac sample day, which only a development server serves (`/?sample`).

const SKIES = ["dawn", "day", "dusk", "night"] as const;
// Evening, so the whole sample day has happened (it ends at 17:56). Lisbon is on UTC in November;
// the config pins the time zone, so the clock reads 18:30 on every machine.
const NOW = new Date("2026-11-15T18:30:00Z");
const LOG_KEY = "naptap.log.v1";
const DEVICE_KEY = "naptap.reminders.device.v1";

async function stubPushOn(page: Page) {
  await page.route("**/api/reminders", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await page.addInitScript(
    ({ vapidKey, deviceKey }) => {
      const base64 = vapidKey.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(vapidKey.length / 4) * 4, "=");
      const raw = atob(base64);
      const keyBytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) keyBytes[i] = raw.charCodeAt(i);
      const fakeSub = {
        options: { userVisibleOnly: true, applicationServerKey: keyBytes.buffer },
        toJSON: () => ({
          endpoint: "https://fcm.googleapis.com/fcm/send/screenshot-stub",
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
        value: { register: async () => fakeReg, ready: Promise.resolve(fakeReg) },
        configurable: true,
      });
      localStorage.setItem(deviceKey, "A".repeat(43));
    },
    { vapidKey: E2E_VAPID_PUBLIC_KEY, deviceKey: DEVICE_KEY },
  );
}

async function openApp(page: Page, sky: (typeof SKIES)[number]) {
  await page.clock.install({ time: NOW });
  await page.clock.pauseAt(NOW);
  await page.goto("/?sample");
  await expect(page.getByRole("button", { name: "Sono", exact: true })).toBeVisible();
  await page.evaluate(
    ([key, theme]) => {
      const log = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...log, skyTheme: theme }));
    },
    [LOG_KEY, sky] as const,
  );
  await page.goto("/");
  await expect(page.locator(`.sky.sky-${sky}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Sono", exact: true })).toBeVisible();
}

// The development server's own badge (bottom left) would sit on top of the dock in every picture.
const hideDevBadge = (page: Page) => page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });

const tab = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Navegação principal" }).getByRole("button", { name, exact: true }).click();

// Each screen: how to reach it from Hoje, and what must be on screen before the picture.
const SCREENS: Record<string, (page: Page) => Promise<void>> = {
  today: async (page) => {
    await expect(page.locator(".naptap-list")).toBeVisible();
  },
  "today-sleep-panel": async (page) => {
    await page.getByRole("button", { name: "Sono", exact: true }).click();
    await expect(page.locator(".naptap-quick-panel, [class*='-panel']").first()).toBeVisible();
  },
  // The sample day still has a nap due at 18:45.
  "today-plan-wheels": async (page) => {
    await page.getByRole("button", { name: /mudar para simular$/ }).click();
    const minutes = page.locator("#plan-nap-3-length-minute");
    await minutes.press("PageDown");
    await expect(page.getByRole("button", { name: "Repor", exact: true })).toBeAttached();
    // The wheel turns to 05 smoothly, also with motion reduced: 44px a number.
    await expect.poll(() => minutes.evaluate((wheel) => wheel.scrollTop % (60 * 44))).toBe(5 * 44);
  },
  // Asleep since 17:57, so the nap the sample day still had due is the running one.
  "today-plan-running": async (page) => {
    await page.evaluate((key) => {
      const log = JSON.parse(localStorage.getItem(key) ?? "{}");
      const nap = { id: "running", kind: "sleep", startedAt: "2026-11-15T17:57:00.000Z", endedAt: null, sleepKind: "nap", note: "" };
      localStorage.setItem(key, JSON.stringify({ ...log, entries: [...log.entries, nap] }));
    }, LOG_KEY);
    await page.goto("/");
    await page.locator('.naptap-plan-sleep[data-state="running"] .naptap-plan-block').click();
    await expect(page.getByRole("button", { name: "Editar o registo", exact: true })).toBeVisible();
  },
  // The same sleep as the night: the card breathes (still here, motion is reduced) and has a stop.
  "today-night-running": async (page) => {
    await page.evaluate((key) => {
      const log = JSON.parse(localStorage.getItem(key) ?? "{}");
      const night = { id: "running", kind: "sleep", startedAt: "2026-11-15T17:57:00.000Z", endedAt: null, sleepKind: "night", note: "" };
      localStorage.setItem(key, JSON.stringify({ ...log, entries: [...log.entries, night] }));
    }, LOG_KEY);
    await page.goto("/");
    await expect(page.locator(".naptap-plan-night .naptap-plan-running")).toBeVisible();
  },
  "today-diaper-panel": async (page) => {
    await page.getByRole("button", { name: "Fralda", exact: true }).click();
    await expect(page.locator(".naptap-diaper-panel")).toBeVisible();
  },
  "today-add": async (page) => {
    await page.getByRole("button", { name: "Registar", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Registar" })).toBeVisible();
  },
  // The foot of the list, clear of the + and the tab bar.
  "today-end": async (page) => {
    await page.locator(".naptap-scroll").evaluate((scroller) => scroller.scrollTo(0, scroller.scrollHeight));
    await expect(page.getByRole("button", { name: "Ver o dia todo" })).toBeInViewport();
  },
  // A short note, one cut after three lines, and one long line beside a value.
  "today-notes": async (page) => {
    await page.evaluate((key) => {
      const log = JSON.parse(localStorage.getItem(key) ?? "{}");
      const notes = ["Adormeceu ao colo", "Adormeceu ao colo\nAcordou uma vez\nVoltou a dormir sozinho\nLuz apagada"];
      const note = "Depois do banho, ainda no muda-fraldas, com a pele um pouco vermelha; creme aplicado e sem chorar desta vez.";
      const diaper = { id: "noted", kind: "diaper", at: "2026-11-15T18:10:00.000Z", condition: "both", note };
      let next = 0;
      const entries = log.entries.toReversed().map((entry: { kind: string }) =>
        entry.kind === "sleep" && next < notes.length ? { ...entry, note: notes[next++] } : entry,
      );
      localStorage.setItem(key, JSON.stringify({ ...log, entries: [...entries.toReversed(), diaper] }));
    }, LOG_KEY);
    await page.goto("/");
    await page.locator(".naptap-item-note").first().waitFor();
    await page.locator(".naptap-list").evaluate((list) => list.scrollIntoView({ block: "start" }));
  },
  "edit-entry": async (page) => {
    await page.locator(".naptap-item-open").first().click();
    await expect(page.locator(".naptap-edit")).toBeVisible();
  },
  "edit-entry-wheels": async (page) => {
    await page.locator(".naptap-item-open").first().click();
    await page.getByRole("button", { name: /, Hora$/ }).first().click();
    await expect(page.getByRole("spinbutton", { name: "Hora", exact: true })).toBeVisible();
  },
  day: async (page) => {
    await tab(page, "Dia");
    await expect(page.getByTestId("sky-track")).toBeVisible();
  },
  "day-past": async (page) => {
    await tab(page, "Dia");
    await page.getByRole("button", { name: "sábado, 14 de novembro" }).click();
    await expect(page.getByRole("region", { name: "Rotina do dia" })).toBeVisible();
  },
  week: async (page) => {
    await tab(page, "Dia");
    await page.getByRole("button", { name: "Semana" }).first().click();
    await expect(page.locator(".naptap-week-day").first()).toBeVisible();
  },
  routine: async (page) => {
    await tab(page, "Rotina");
    await expect(page.locator(".naptap-routine, main").first()).toBeVisible();
  },
  "routine-adjust": async (page) => {
    await tab(page, "Rotina");
    await page.getByRole("button", { name: "Ajustar", exact: true }).click();
    await page.getByRole("button", { name: /^Primeira janela/ }).click();
    await expect(page.locator("#routine-wakeWindow-min-drum")).toBeVisible();
  },
  "today-reminders": async (page) => {
    await stubPushOn(page);
    await page.evaluate((key) => {
      const log = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(
        key,
        JSON.stringify({
          ...log,
          reminders: [
            { target: { kind: "sleep" }, afterMs: 30 * 60_000, times: [] },
            { target: { kind: "diaper" }, times: ["21:00"], since: { "21:00": "2026-11-15T12:00:00.000Z" } },
          ],
        }),
      );
    }, LOG_KEY);
    await page.goto("/");
    await expect(page.getByTestId("naptap-due-reminders")).toBeVisible();
    await expect(page.getByTestId("sky-orb-sleep")).toHaveAttribute("data-reminded", "due");
    await expect(page.getByTestId("sky-orb-diaper")).toHaveAttribute("data-reminded", "armed");
  },
  reminders: async (page) => {
    await stubPushOn(page);
    await page.evaluate((key) => {
      const log = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(
        key,
        JSON.stringify({
          ...log,
          reminders: [
            { target: { kind: "breast" }, afterMs: 180 * 60_000, times: [] },
            { target: { kind: "medicine" }, times: ["08:00", "20:00"], since: { "08:00": "2026-11-15T06:00:00.000Z", "20:00": "2026-11-15T06:00:00.000Z" } },
          ],
        }),
      );
    }, LOG_KEY);
    await page.goto("/");
    await page.getByTestId("naptap-reminders-open").click();
    await expect(page.getByTestId("naptap-reminders-status")).toBeVisible();
  },
  account: async (page) => {
    await tab(page, "Conta");
    await expect(page.locator(".naptap-account")).toBeVisible();
  },
};

for (const sky of SKIES) {
  for (const [screen, reach] of Object.entries(SCREENS)) {
    test(`${sky} ${screen}`, async ({ page }) => {
      await openApp(page, sky);
      await reach(page);
      await hideDevBadge(page);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: `test-results/screenshots/${sky}-${screen}.png`,
        fullPage: true,
        animations: "disabled",
        caret: "hide",
      });
    });
  }

  // One picture per card: the board is far taller than a full-page capture can draw (Chrome
  // leaves most of a page that tall blank), and a card is the unit a change is checked against.
  test(`${sky} design board`, async ({ page }) => {
    await page.clock.install({ time: NOW });
    await page.clock.pauseAt(NOW);
    await page.goto("/design");
    await page.locator(".naptap-design").first().waitFor();
    await page.getByRole("group", { name: "Sky" }).getByRole("button").nth(SKIES.indexOf(sky)).click();
    await expect(page.getByTestId("design-board")).toHaveClass(new RegExp(`\\bsky-${sky}\\b`));
    await hideDevBadge(page);
    await page.evaluate(() => document.fonts.ready);
    for (const card of await page.locator("[data-design-card]").all()) {
      const id = await card.getAttribute("data-design-card");
      await card.screenshot({ path: `test-results/screenshots/design/${sky}-${id}.png`, animations: "disabled", caret: "hide" });
    }
  });
}
