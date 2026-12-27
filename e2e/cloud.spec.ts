import { expect, test, type Browser, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// The cloud copy (ADR 0001) on a server with NEXT_PUBLIC_CLOUD_BACKUP=1. A parent signs
// in on one phone using the 6-digit email code (so installed home-screen apps never leave for
// the browser), logs, and restores the log on a second, fresh phone. The code is read from the
// dev mailer's outbox file. The cloud copy answers 404 until there is a backup, so unlike
// smoke.spec.ts this does not fail on console errors.
const OUTBOX = ".data/e2e-outbox.txt";

function lastCodeFor(email: string): string {
  const lines = readFileSync(OUTBOX, "utf8").trim().split("\n");
  const line = lines.reverse().find((entry) => entry.startsWith(`${email} `));
  if (!line) throw new Error(`no sign-in code for ${email}`);
  return line.slice(email.length + 1);
}

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText(`Enviámos um código para ${email}`)).toBeVisible();
  await page.getByLabel("Código", { exact: true }).fill(lastCodeFor(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByTestId("naptap-cloud")).toContainText(`Sessão iniciada como ${email}`);
  await expect(page).toHaveURL("/");
}

// Sign-in emails are limited per network, and every test here would otherwise come from the same
// one. Each phone claims an address of its own, as it would behind a real proxy (the dev server
// reads x-forwarded-for; on Vercel the platform sets it).
const phoneAddress = () => `203.0.113.${1 + Math.floor(Math.random() * 250)}`;

async function freshPhone(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { "x-forwarded-for": phoneAddress() },
  });
  return { context, page: await context.newPage() };
}

test("signing in needs the privacy note accepted: without it nothing is sent, with it the note is one tap away", async ({
  browser,
}) => {
  const email = `sem-${Date.now()}@example.com`;
  const phone = await freshPhone(browser);
  await phone.page.clock.install();
  await phone.page.goto("/");
  await phone.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await phone.page.getByLabel("Email", { exact: true }).fill(email);
  await phone.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(phone.page.getByText("Para entrar, aceite a nota de privacidade.")).toBeVisible();
  await expect(phone.page.getByText(`Enviámos um código para ${email}`)).toHaveCount(0);
  const outbox = (() => {
    try {
      return readFileSync(OUTBOX, "utf8");
    } catch {
      return "";
    }
  })();
  expect(outbox).not.toContain(email);

  // The note opens in another tab, so the address typed here is not lost.
  const note = phone.page.getByRole("link", { name: "nota de privacidade" });
  await expect(note).toHaveAttribute("href", "/privacidade");
  await expect(note).toHaveAttribute("target", "_blank");
  const page = await phone.context.newPage();
  await page.goto("/privacidade");
  await expect(page.getByRole("heading", { name: "Nota de privacidade", level: 1 })).toBeVisible();
  for (const heading of ["O que é guardado", "Onde fica", "Durante quanto tempo", "Como apagar"]) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  await expect(page.getByText("privacidade@kairanlabs.com").first()).toBeVisible();

  await phone.page.getByRole("checkbox").check();
  await phone.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(phone.page.getByText(`Enviámos um código para ${email}`)).toBeVisible();

  // Going back keeps the email ready, clears the pending code prompt and sends no form. The submit
  // is counted, not only its effect: the code step opened again a moment later, once the server
  // had answered, so the checks below could pass before it. The page's clock moves on because Voltar
  // right after Entrar, in the same place, is taken for a double tap.
  await phone.page.evaluate(() => {
    document.addEventListener("submit", () => (document.body.dataset.submitted = "yes"), true);
  });
  await phone.page.clock.fastForward(1_000);
  await phone.page.getByRole("button", { name: "Voltar", exact: true }).click();
  expect(await phone.page.evaluate(() => document.body.dataset.submitted)).toBeUndefined();
  await expect(phone.page.getByLabel("Email", { exact: true })).toHaveValue(email);
  await expect(phone.page.getByText(`Enviámos um código para ${email}`)).toHaveCount(0);
  await phone.context.close();
});

test("sign in with the code stays inside the app, survives switching tabs or reloading, and a fresh phone gets the log by itself", async ({
  browser,
}) => {
  const email = `mae-${Date.now()}@example.com`;

  const first = await freshPhone(browser);
  await first.page.goto("/");
  await first.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await first.page.getByLabel("Email", { exact: true }).fill(email);
  await first.page.getByRole("checkbox").check();
  await first.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(first.page.getByText(`Enviámos um código para ${email}`)).toBeVisible();

  // Switching away (or iOS reloading the installed app while the parent checks mail) keeps the code step open.
  await first.page.reload();
  await first.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await expect(first.page.getByLabel("Código", { exact: true })).toBeVisible();

  // Linking checks the server for a copy as soon as the parent is signed in.
  const linkCheck = first.page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/backup" && response.request().method() === "GET",
  );
  await first.page.getByLabel("Código", { exact: true }).fill(lastCodeFor(email));
  await first.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await linkCheck;
  await expect(first.page).toHaveURL("/");

  await first.page.getByText("Hoje", { exact: true }).click();
  await first.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await first.page.getByRole("button", { name: "Molhada", exact: true }).click();
  await expect(first.page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);

  // The change is uploaded at once, without a foreground or a tap.
  await first.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await expect(first.page.getByTestId("naptap-cloud")).toContainText("Copiado às");
  const session = await first.context.cookies();
  await first.context.close();

  // A new phone with an empty log, signed in to the same account.
  const second = await freshPhone(browser);
  await second.context.addCookies(session);
  await second.page.goto("/");
  await second.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  // An empty phone gets the copy by itself: no question to answer.
  await expect(second.page.getByTestId("naptap-cloud")).toContainText("Diário restaurado da cópia na nuvem.");
  await expect(second.page.getByTestId("naptap-cloud")).toContainText("Copiado às");
  await expect(second.page.getByRole("button", { name: "Restaurar", exact: true })).toHaveCount(0);
  await second.page.getByText("Hoje", { exact: true }).click();
  await expect(second.page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);
  await second.context.close();
});

test("wrong codes show an alert, 5 wrong codes lock for 5 minutes, and a used code cannot be reused", async ({
  browser,
}) => {
  const email = `cod-${Date.now()}@example.com`;
  const phone = await freshPhone(browser);
  await phone.page.goto("/");
  await phone.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await phone.page.getByLabel("Email", { exact: true }).fill(email);
  await phone.page.getByRole("checkbox").check();
  await phone.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(phone.page.getByText(`Enviámos um código para ${email}`)).toBeVisible();

  const realCode = lastCodeFor(email);
  const wrongCode = realCode === "000000" ? "111111" : "000000";

  const cloud = phone.page.getByTestId("naptap-cloud");
  for (let i = 0; i < 4; i += 1) {
    await phone.page.getByLabel("Código", { exact: true }).fill(wrongCode);
    await Promise.all([
      phone.page.waitForResponse((response) => response.request().method() === "POST"),
      phone.page.getByRole("button", { name: "Entrar", exact: true }).click(),
    ]);
    await expect(cloud.getByRole("alert")).toContainText("não é válido");
  }
  await phone.page.getByLabel("Código", { exact: true }).fill(wrongCode);
  await Promise.all([
    phone.page.waitForResponse((response) => response.request().method() === "POST"),
    phone.page.getByRole("button", { name: "Entrar", exact: true }).click(),
  ]);
  await expect(cloud.getByRole("alert")).toContainText("5 minutos");
  await phone.context.close();

  // Separate address: sign in with the code once, then confirm the same code cannot be used again.
  const other = `tio-${Date.now()}@example.com`;
  const first = await freshPhone(browser);
  await signIn(first.page, other);
  const usedCode = lastCodeFor(other);
  await first.context.close();

  const second = await freshPhone(browser);
  await second.page.goto("/");
  await second.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await second.page.getByLabel("Email", { exact: true }).fill(other);
  await second.page.getByRole("checkbox").check();
  await second.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(second.page.getByText(`Enviámos um código para ${other}`)).toBeVisible();
  await second.page.getByLabel("Código", { exact: true }).fill(usedCode);
  await second.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(second.page.getByTestId("naptap-cloud").getByRole("alert")).toContainText("não é válido");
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
  await first.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await first.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(first.page.getByTestId("naptap-cloud")).toContainText("Copiado às");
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
  await second.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  const cloud = second.page.getByTestId("naptap-cloud");
  await expect(cloud).toContainText("diários diferentes");
  await expect(cloud).toContainText("1 registo");

  second.page.on("dialog", (dialog) => void dialog.accept());
  await second.page.getByRole("button", { name: "Manter o diário deste telemóvel" }).click();
  await expect(cloud).toContainText("Copiado às");
  await second.context.close();
});

test("deleting the account signs out and keeps the log on the phone", async ({ browser }) => {
  const email = `avo-${Date.now()}@example.com`;
  const phone = await freshPhone(browser);
  await signIn(phone.page, email);
  await phone.page.getByText("Hoje", { exact: true }).click();
  await phone.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await phone.page.getByRole("button", { name: "Molhada", exact: true }).click();
  await phone.page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await phone.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const cloud = phone.page.getByTestId("naptap-cloud");
  await expect(cloud).toContainText("Copiado às");

  // The question is a sheet in the app, not the browser's alert; Cancelar leaves the account alone.
  await phone.page.getByRole("button", { name: "Apagar a conta" }).click();
  const sheet = phone.page.getByRole("alertdialog");
  await expect(sheet).toContainText("Apagar a conta e a cópia na nuvem?");
  await sheet.getByRole("button", { name: "Cancelar" }).click();
  await expect(sheet).toHaveCount(0);
  expect(await phone.page.evaluate(() => fetch("/api/session").then((r) => r.json()))).toMatchObject({ signedIn: true });
  await phone.page.getByRole("button", { name: "Apagar a conta" }).click();
  await phone.page.getByRole("alertdialog").getByRole("button", { name: "Apagar a conta" }).click();
  await expect(cloud.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  const session = await phone.page.evaluate(() => fetch("/api/session").then((r) => r.json()));
  expect(session).toEqual({ signedIn: false });
  expect(await phone.page.evaluate(() => localStorage.getItem("naptap.backup.v1"))).toBeNull();

  await phone.page.getByText("Hoje", { exact: true }).click();
  await expect(phone.page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);
  await phone.context.close();
});

test("the cloud copy cannot be read after sign-in: the group says so, and Tentar outra vez links the phone", async ({
  browser,
}) => {
  const email = `erro-${Date.now()}@example.com`;
  const phone = await freshPhone(browser);
  // The first look at the cloud copy fails, as it would offline or on a server error.
  let down = true;
  await phone.page.route("**/api/backup", (route) =>
    down && route.request().method() === "GET" ? route.fulfill({ status: 503, body: "{}" }) : route.fallback(),
  );
  await signIn(phone.page, email);
  const cloud = phone.page.getByTestId("naptap-cloud");
  await expect(cloud).toContainText("Sem ligação à cópia na nuvem.");
  // Not stuck: the parent can still leave.
  await expect(cloud.getByRole("button", { name: "Sair" })).toBeVisible();

  down = false;
  await cloud.getByRole("button", { name: "Tentar outra vez" }).click();
  await expect(cloud).not.toContainText("Sem ligação à cópia na nuvem.");
  await expect(cloud.getByRole("button", { name: "Tentar outra vez" })).toHaveCount(0);
  // Linked: an empty phone has nothing to copy yet.
  await expect(cloud).toContainText("Ainda sem nada para copiar");
  await phone.context.close();
});

test("a delete that does not get through says so, and Apagar a conta again deletes", async ({ browser }) => {
  const email = `apagar-${Date.now()}@example.com`;
  const phone = await freshPhone(browser);
  await signIn(phone.page, email);
  const cloud = phone.page.getByTestId("naptap-cloud");
  await expect(cloud).toContainText("Ainda sem nada para copiar");

  // The server action does not get through, as offline.
  let down = true;
  await phone.page.route("**/*", (route) =>
    down && route.request().method() === "POST" && route.request().headers()["next-action"]
      ? route.abort()
      : route.fallback(),
  );
  const confirmDelete = async () => {
    await cloud.getByRole("button", { name: "Apagar a conta" }).click();
    await phone.page.getByRole("alertdialog").getByRole("button", { name: "Apagar a conta" }).click();
  };
  await confirmDelete();
  await expect(cloud.getByRole("alert")).toContainText("Não foi possível apagar a conta");
  expect(await phone.page.evaluate(() => fetch("/api/session").then((r) => r.json()))).toMatchObject({ signedIn: true });

  down = false;
  await confirmDelete();
  await expect(cloud.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  await expect(cloud.getByRole("alert")).toHaveCount(0);
  expect(await phone.page.evaluate(() => fetch("/api/session").then((r) => r.json()))).toEqual({ signedIn: false });
  await phone.context.close();
});
