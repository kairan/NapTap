import { expect, test as base, type Page } from "@playwright/test";

// Every test collects page and console errors and fails if there is any. A
// hydration mismatch shows up here (React reports it through console.error),
// which the happy-dom tests cannot see.
//
// Nothing is allow-listed: the production build is silent on every
// route. If a benign message ever has to be ignored, filter it below with a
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

const LOG_KEY = "naptap.log.v1";

function storedKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => Object.keys(localStorage));
}

test.describe("routes load without errors", () => {
  test("/", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(nav.getByRole("button", { name: "Hoje" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sono", exact: true })).toBeVisible();
    // A fresh browser context starts with empty storage.
    expect(await storedKeys(page)).toEqual([]);
  });

  test("/sky redirects to /", async ({ page }) => {
    await page.goto("/sky");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Sono", exact: true })).toBeVisible();
  });

  test("/privacidade and /api/reminders are 404 while flags are off, and /sign-in is gone", async ({ request }) => {
    expect((await request.get("/privacidade")).status()).toBe(404);
    expect((await request.get("/sign-in?token=x")).status()).toBe(404);
    expect((await request.put("/api/reminders", { data: {} })).status()).toBe(404);
    expect((await request.get("/api/cron/reminders")).status()).toBe(404);
  });

  // The design board is a developer's page: the e2e server is built without NEXT_PUBLIC_DESIGN_PAGE.
  test("/design is a 404 in a production build", async ({ request }) => {
    expect((await request.get("/design")).status()).toBe(404);
  });

  test("/legacy and the old app's URL are gone", async ({ page, errors }) => {
    const response = await page.goto("/legacy");
    expect(response?.status()).toBe(404);
    expect((await page.goto("/daybook"))?.status()).toBe(404);
    // The browser logs the 404 itself, which is the expected outcome. Drop only that line, so
    // a throw or hydration mismatch on the not-found page still fails the test.
    const notFound = "console: Failed to load resource: the server responded with a status of 404 (Not Found)";
    for (let index = errors.length - 1; index >= 0; index -= 1) {
      if (errors[index] === notFound) errors.splice(index, 1);
    }
  });
});

test("a diaper logged in the UI survives a reload", async ({ page }) => {
  await page.goto("/");
  const diaper = page.getByRole("button", { name: "Fralda", exact: true });
  await expect(diaper).toBeVisible();
  expect(await storedKeys(page)).toEqual([]);

  await diaper.click();
  await page.getByRole("button", { name: "Molhada", exact: true }).click();

  // The new row in the list is the confirmation, e.g. "Fralda 14:19 Molhada".
  const row = page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ });
  await expect(row).toHaveCount(1);

  const saved = JSON.parse(
    (await page.evaluate((key) => localStorage.getItem(key), LOG_KEY)) ?? "null",
  );
  expect(saved.entries).toHaveLength(1);
  expect(saved.entries[0]).toMatchObject({ kind: "diaper", condition: "wet" });

  await page.reload();
  await expect(row).toHaveCount(1);
});

test("with a sleep running, the + on Hoje logs an earlier one and keeps the running one", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sono", exact: true }).click();
  await page.getByRole("button", { name: "Dormir agora", exact: true }).click();

  await page.getByRole("button", { name: "Registar", exact: true }).click();
  await page.getByRole("dialog", { name: "Registar" }).getByRole("button", { name: "Sono", exact: true }).click();
  await expect(page.getByText("Há um sono a decorrer.")).toBeVisible();
  await page.locator("textarea").fill("no carro");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible();

  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), LOG_KEY)) ?? "null");
  expect(saved.entries).toHaveLength(2);
  expect(saved.entries[0]).toMatchObject({ kind: "sleep", endedAt: null });
  expect(saved.entries[1]).toMatchObject({ kind: "sleep", note: "no carro" });
  // Not equal: the form reads the shown second, which may be just before the tap that started the sleep.
  expect(Date.parse(saved.entries[1].endedAt)).toBeLessThanOrEqual(Date.parse(saved.entries[0].startedAt));
});

// A phone that saved its log before the keys were renamed keeps it (src/naptap/storage/legacy-keys.ts).
test("a log saved under the old key name is still there, under the new one", async ({ page }) => {
  const oldKey = "naptap.daybook.v1";
  await page.addInitScript(
    ([key, entryAt]) => {
      // Runs on every navigation: seed once, so the reload below sees what the app wrote.
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          locale: "pt",
          skyTheme: "auto",
          baby: { name: "", birthDate: null },
          eventTypes: [],
          entries: [{ id: "old-1", kind: "diaper", at: entryAt, condition: "wet", note: "" }],
        }),
      );
    },
    [oldKey, new Date(Date.now() - 5 * 60_000).toISOString()] as const,
  );
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);
  expect(await storedKeys(page)).toEqual([LOG_KEY]);

  await page.reload();
  await expect(page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);
  expect(await storedKeys(page)).toEqual([LOG_KEY]);
});

// Only a browser works out which rule wins, and how tall a block is.
test("the running night keeps its height when it is stopped, and a still white ring with motion off and more contrast", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", contrast: "more" });
  await page.clock.setFixedTime(new Date(2026, 8, 28, 20));
  const sleep = (id: string, start: Date, end: Date | null) => ({
    id, kind: "sleep", startedAt: start.toISOString(), endedAt: end?.toISOString() ?? null, sleepKind: "night", note: "",
  });
  const entries = [
    sleep("last-night", new Date(2026, 8, 27, 20), new Date(2026, 8, 28, 7)),
    sleep("tonight", new Date(2026, 8, 28, 19), null),
  ];
  await page.addInitScript(([key, log]) => localStorage.setItem(key, log), [
    LOG_KEY,
    JSON.stringify({ version: 1, baby: { name: "Isaac", birthDate: "2026-04-28" }, entries }),
  ] as const);
  await page.goto("/");

  const night = page.locator(".naptap-plan-night .naptap-plan-block");
  const stop = page.locator(".naptap-plan").getByRole("button", { name: "Acordou", exact: true });
  await expect(stop).toBeVisible();
  await expect(night).toHaveCSS("animation-name", "none");
  await expect(night).toHaveCSS("border-top-color", "rgb(255, 255, 255)");
  const running = (await night.boundingBox())?.height;

  await stop.click();
  await expect(stop).toHaveCount(0);
  expect((await night.boundingBox())?.height).toBe(running);
});

test.describe("a new version (ADR 0014)", () => {
  const comeBack = (page: Page) =>
    page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  test("loads when the parent comes back, and waits while a form is open", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Sono", exact: true })).toBeVisible();
    const live = await page.request.get("/version");
    expect(live.status()).toBe(200);
    expect(await live.text()).toBe("local");
    await page.route("**/version", (route) => route.fulfill({ body: "new" }));

    await page.locator(".naptap-top-link").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    const asked = page.waitForResponse("**/version");
    await comeBack(page);
    await asked;
    await expect(page.getByRole("dialog")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    const loaded = page.waitForEvent("load");
    await comeBack(page);
    await loaded;
    await expect(page.getByRole("button", { name: "Sono", exact: true })).toBeVisible();
  });
});
