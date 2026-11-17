import { expect, test, type Page } from "@playwright/test";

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
  "today-diaper-panel": async (page) => {
    await page.getByRole("button", { name: "Fralda", exact: true }).click();
    await expect(page.locator(".naptap-diaper-panel")).toBeVisible();
  },
  "edit-entry": async (page) => {
    await page.locator(".naptap-item-open").first().click();
    await expect(page.locator(".naptap-edit")).toBeVisible();
  },
  day: async (page) => {
    await tab(page, "Dia");
    await expect(page.getByTestId("sky-track")).toBeVisible();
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
