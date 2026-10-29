import { expect, test, type Browser, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// The cloud copy (ADR 0001) on a server with NEXT_PUBLIC_CLOUD_BACKUP=1. A parent signs
// in on one phone, logs, and restores the log on a second, fresh phone. The magic link is
// read from the dev mailer's outbox file. The cloud copy answers 404 until there is a
// backup, so unlike smoke.spec.ts this does not fail on console errors.
const OUTBOX = ".data/e2e-outbox.txt";

function lastLinkFor(email: string): string {
  const lines = readFileSync(OUTBOX, "utf8").trim().split("\n");
  const line = lines.reverse().find((entry) => entry.startsWith(`${email} `));
  if (!line) throw new Error(`no sign-in link for ${email}`);
  return line.slice(email.length + 1);
}

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByText("Conta", { exact: true }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText(`Enviámos uma ligação para ${email}`)).toBeVisible();
  // The link opens a page that spends nothing; the button signs in.
  await page.goto(lastLinkFor(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function freshPhone(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  return { context, page: await context.newPage() };
}

test("sign in, log, then restore the log on a fresh phone", async ({ browser }) => {
  const email = `mae-${Date.now()}@example.com`;

  const first = await freshPhone(browser);
  await signIn(first.page, email);
  await first.page.getByText("Hoje", { exact: true }).click();
  await first.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await first.page.getByRole("button", { name: "Molhada", exact: true }).click();
  await expect(first.page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);

  // Coming back to the foreground uploads at once, instead of waiting 10 seconds.
  await first.page.getByText("Conta", { exact: true }).click();
  await first.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(first.page.getByTestId("sky-cloud")).toContainText("Copiado às");
  const session = await first.context.cookies();
  await first.context.close();

  // A new phone with an empty log, signed in to the same account. A second link for the
  // same email within 30 seconds is refused by design, so it takes the session instead.
  const second = await freshPhone(browser);
  await second.context.addCookies(session);
  await second.page.goto("/");
  await second.page.getByText("Conta", { exact: true }).click();
  await expect(second.page.getByTestId("sky-cloud")).toContainText("já tem uma cópia");
  await second.page.getByRole("button", { name: "Restaurar", exact: true }).click();
  await expect(second.page.getByTestId("sky-cloud")).toContainText("Copiado às");
  await second.page.getByText("Hoje", { exact: true }).click();
  await expect(second.page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);
  await second.context.close();
});

test("a link that was already used says so, instead of dropping the parent on Hoje", async ({ browser }) => {
  const email = `tio-${Date.now()}@example.com`;
  const first = await freshPhone(browser);
  await signIn(first.page, email);
  await first.context.close();

  const second = await freshPhone(browser);
  await second.page.goto(lastLinkFor(email));
  await second.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(second.page).toHaveURL(/\/entrar\?failed=1$/);
  await expect(second.page.getByRole("alert")).toContainText("A ligação já não é válida");
  await second.context.close();
});

test("both phones have a log: the parent chooses, and keeping this phone replaces the copy", async ({
  browser,
}) => {
  const email = `pai-${Date.now()}@example.com`;
  const diaperRow = /^Fralda \d{2}:\d{2} (Molhada|Suja)$/;

  const first = await freshPhone(browser);
  await signIn(first.page, email);
  await first.page.getByText("Hoje", { exact: true }).click();
  await first.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await first.page.getByRole("button", { name: "Molhada", exact: true }).click();
  await first.page.getByText("Conta", { exact: true }).click();
  await first.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(first.page.getByTestId("sky-cloud")).toContainText("Copiado às");
  const session = await first.context.cookies();
  await first.context.close();

  // Another phone that already has its own log, then signs in to the same account.
  const second = await freshPhone(browser);
  await second.page.goto("/");
  await second.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await second.page.getByRole("button", { name: "Suja", exact: true }).click();
  await expect(second.page.getByRole("button", { name: diaperRow })).toHaveCount(1);
  await second.context.addCookies(session);
  await second.page.reload();
  await second.page.getByText("Conta", { exact: true }).click();
  const cloud = second.page.getByTestId("sky-cloud");
  await expect(cloud).toContainText("diários diferentes");
  await expect(cloud).toContainText("1 registo");

  second.page.on("dialog", (dialog) => void dialog.accept());
  await second.page.getByRole("button", { name: "Manter o diário deste telemóvel" }).click();
  await expect(cloud).toContainText("Copiado às");
  await second.context.close();
});

test("a restore offered to an empty phone becomes a choice once the parent logs something", async ({
  browser,
}) => {
  const email = `tia-${Date.now()}@example.com`;

  const first = await freshPhone(browser);
  await signIn(first.page, email);
  await first.page.getByText("Hoje", { exact: true }).click();
  await first.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await first.page.getByRole("button", { name: "Molhada", exact: true }).click();
  await first.page.getByText("Conta", { exact: true }).click();
  await first.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(first.page.getByTestId("sky-cloud")).toContainText("Copiado às");
  const session = await first.context.cookies();
  await first.context.close();

  const second = await freshPhone(browser);
  await second.context.addCookies(session);
  await second.page.goto("/");
  await second.page.getByText("Conta", { exact: true }).click();
  const cloud = second.page.getByTestId("sky-cloud");
  await expect(cloud).toContainText("Restaurar neste telemóvel?");

  await second.page.getByText("Hoje", { exact: true }).click();
  await second.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await second.page.getByRole("button", { name: "Suja", exact: true }).click();
  await second.page.getByText("Conta", { exact: true }).click();
  await expect(cloud).toContainText("diários diferentes");
  await expect(cloud.getByRole("button", { name: "Restaurar a cópia" })).toBeVisible();
  await second.context.close();
});

test("deleting the account signs out and keeps the log on the phone", async ({ browser }) => {
  const email = `avo-${Date.now()}@example.com`;
  const phone = await freshPhone(browser);
  await signIn(phone.page, email);
  await phone.page.getByText("Hoje", { exact: true }).click();
  await phone.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await phone.page.getByRole("button", { name: "Molhada", exact: true }).click();
  await phone.page.getByText("Conta", { exact: true }).click();
  await phone.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const cloud = phone.page.getByTestId("sky-cloud");
  await expect(cloud).toContainText("Copiado às");

  phone.page.on("dialog", (dialog) => void dialog.accept());
  await phone.page.getByRole("button", { name: "Apagar a conta" }).click();
  await expect(cloud.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  const session = await phone.page.evaluate(() => fetch("/api/session").then((r) => r.json()));
  expect(session).toEqual({ signedIn: false });
  expect(await phone.page.evaluate(() => localStorage.getItem("naptap.daybook.backup.v1"))).toBeNull();

  await phone.page.getByText("Hoje", { exact: true }).click();
  await expect(phone.page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);
  await phone.context.close();
});
