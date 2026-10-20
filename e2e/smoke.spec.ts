import { expect, test as base, type Page } from "@playwright/test";

// Every test collects page and console errors and fails if there is any. A
// hydration mismatch shows up here (React reports it through console.error),
// which the happy-dom tests cannot see.
//
// Nothing is allow-listed: the production build is silent on all three
// routes. If a benign message ever has to be ignored, filter it below with a
// comment saying why.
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

const DAYBOOK_KEY = "naptap.daybook.v1";

function storedKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => Object.keys(localStorage));
}

test.describe("routes load without errors", () => {
  test("/ (Daybook)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Ir para hoje" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Previsões de sono" }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation").getByRole("button", { name: "Início" }),
    ).toBeVisible();
    // A fresh browser context starts with empty storage.
    expect(await storedKeys(page)).toEqual([]);
  });

  test("/sky", async ({ page }) => {
    await page.goto("/sky");
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(nav.getByRole("button", { name: "Hoje" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sono", exact: true })).toBeVisible();
    expect(await storedKeys(page)).toEqual([]);
  });

  test("/legacy", async ({ page }) => {
    await page.goto("/legacy");
    const nav = page.getByRole("navigation", { name: "App" });
    await expect(nav.getByRole("button", { name: "Today" })).toBeVisible();
    await expect(page.getByText("Nothing logged yet")).toBeVisible();
    expect(await storedKeys(page)).toEqual([]);
  });
});

test("/sky: a diaper logged in the UI survives a reload", async ({ page }) => {
  await page.goto("/sky");
  const diaper = page.getByRole("button", { name: "Fralda", exact: true });
  await expect(diaper).toBeVisible();
  expect(await storedKeys(page)).toEqual([]);

  await diaper.click();
  await page.getByRole("button", { name: "Molhada", exact: true }).click();

  // The new row in the list is the confirmation, e.g. "Fralda 14:19 Molhada".
  const row = page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ });
  await expect(row).toHaveCount(1);

  const saved = JSON.parse(
    (await page.evaluate((key) => localStorage.getItem(key), DAYBOOK_KEY)) ?? "null",
  );
  expect(saved.entries).toHaveLength(1);
  expect(saved.entries[0]).toMatchObject({ kind: "diaper", condition: "wet" });

  await page.reload();
  await expect(row).toHaveCount(1);
});
