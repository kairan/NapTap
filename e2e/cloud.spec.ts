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
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText(`Enviámos uma ligação para ${email}`)).toBeVisible();
  // The link opens a page that spends nothing; the button signs in.
  await page.goto(lastLinkFor(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  // Exactly "/" on the same origin: a regex for the path alone passed when the server answered with
  // its bind address (0.0.0.0), a different origin with no session cookie and no diary.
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
  await phone.page.goto("/");
  await phone.page.getByText("Conta", { exact: true }).click();
  await phone.page.getByLabel("Email", { exact: true }).fill(email);
  await phone.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(phone.page.getByText("Para entrar, aceite a nota de privacidade.")).toBeVisible();
  await expect(phone.page.getByText(`Enviámos uma ligação para ${email}`)).toHaveCount(0);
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
  await expect(phone.page.getByText(`Enviámos uma ligação para ${email}`)).toBeVisible();

  // The notice of the attempt that went out does not stay under the refusal of the next one.
  await phone.page.getByRole("checkbox").uncheck();
  await phone.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(phone.page.getByText("Para entrar, aceite a nota de privacidade.")).toBeVisible();
  await expect(phone.page.getByText(`Enviámos uma ligação para ${email}`)).toHaveCount(0);
  await phone.context.close();
});

test("sign in, log, then a fresh phone gets the log by itself", async ({ browser }) => {
  const email = `mae-${Date.now()}@example.com`;

  const first = await freshPhone(browser);
  // Linking checks the server for a copy as soon as the parent is signed in. An entry logged
  // before that answer comes back is a log to copy or discard, which asks a question instead of
  // uploading; the first request after a restart also compiles the route in dev, so wait for it.
  const linkCheck = first.page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/backup" && response.request().method() === "GET",
  );
  await signIn(first.page, email);
  await linkCheck;
  await first.page.getByText("Hoje", { exact: true }).click();
  await first.page.getByRole("button", { name: "Fralda", exact: true }).click();
  await first.page.getByRole("button", { name: "Molhada", exact: true }).click();
  await expect(first.page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);

  // The change is uploaded at once, without a foreground or a tap.
  await first.page.getByText("Conta", { exact: true }).click();
  await expect(first.page.getByTestId("naptap-cloud")).toContainText("Copiado às");
  const session = await first.context.cookies();
  await first.context.close();

  // A new phone with an empty log, signed in to the same account. A second link for the
  // same email within 30 seconds is refused by design, so it takes the session instead.
  const second = await freshPhone(browser);
  await second.context.addCookies(session);
  await second.page.goto("/");
  await second.page.getByText("Conta", { exact: true }).click();
  // An empty phone gets the copy by itself: no question to answer.
  await expect(second.page.getByTestId("naptap-cloud")).toContainText("Diário restaurado da cópia na nuvem.");
  await expect(second.page.getByTestId("naptap-cloud")).toContainText("Copiado às");
  await expect(second.page.getByRole("button", { name: "Restaurar", exact: true })).toHaveCount(0);
  await second.page.getByText("Hoje", { exact: true }).click();
  await expect(second.page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);
  await second.context.close();
});

test("opening the link, even many times, or a post from another site, does not spend the token", async ({
  browser,
}) => {
  const email = `tia2-${Date.now()}@example.com`;
  const request = await freshPhone(browser);
  await request.page.goto("/");
  await request.page.getByText("Conta", { exact: true }).click();
  await request.page.getByLabel("Email", { exact: true }).fill(email);
  await request.page.getByRole("checkbox").check();
  await request.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(request.page.getByText(`Enviámos uma ligação para ${email}`)).toBeVisible();
  await request.context.close();

  const link = lastLinkFor(email);
  const phone = await freshPhone(browser);
  // What a mail scanner does: GET the link, repeatedly.
  await phone.page.goto(link);
  await phone.page.goto(link);
  // The page keeps the token out of the Referer of other sites, but not out of Origin (see ADR 0001).
  expect((await phone.page.request.get(link)).headers()["referrer-policy"]).toBe("same-origin");
  await expect(phone.page).toHaveURL(/\/sign-in\?token=/);
  // A form on another site posts the token: refused.
  const token = new URL(link).searchParams.get("token") ?? "";
  const refused = await phone.page.request.post("/api/auth/verify", {
    form: { token },
    headers: { "sec-fetch-site": "cross-site" },
  });
  expect(refused.status()).toBe(403);
  // The parent's tap still works.
  await phone.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(phone.page).toHaveURL("/");
  expect(await phone.page.evaluate(() => fetch("/api/session").then((r) => r.json()))).toMatchObject({
    signedIn: true,
    email,
  });
  await phone.context.close();
});

test("the button locks while the sign-in is in flight, so a second tap cannot drop the session", async ({
  browser,
}) => {
  const email = `tio2-${Date.now()}@example.com`;
  const first = await freshPhone(browser);
  await first.page.goto("/");
  await first.page.getByText("Conta", { exact: true }).click();
  await first.page.getByLabel("Email", { exact: true }).fill(email);
  await first.page.getByRole("checkbox").check();
  await first.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(first.page.getByText(`Enviámos uma ligação para ${email}`)).toBeVisible();
  await first.context.close();

  const phone = await freshPhone(browser);
  // The sign-in request is held until the test lets it go, not for a fixed time: on a slow runner
  // a timer can run out first.
  let posts = 0;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await phone.page.route("**/api/auth/verify", async (route) => {
    posts += 1;
    await held;
    await route.continue();
  });
  await phone.page.goto(lastLinkFor(email));
  // While the POST is held the page is mid-navigation, and a read of it can wait on that navigation
  // for good (it did, after a fresh build). So the page notes the lock as the tap submits (after its
  // own lock, which listens first), and the test reads the note after the redirect.
  await phone.page.evaluate(() => {
    const form = document.getElementById("sign-in-form") as HTMLFormElement;
    const button = form.querySelector("button") as HTMLButtonElement;
    form.addEventListener("submit", () => {
      sessionStorage.setItem("e2e-locked-on-tap", String(button.disabled));
    });
  });
  await phone.page.getByRole("button", { name: "Entrar", exact: true }).click({ noWaitAfter: true });
  await expect.poll(() => posts).toBe(1);
  release();
  await expect(phone.page).toHaveURL(/\/$/);
  expect(await phone.page.evaluate(() => sessionStorage.getItem("e2e-locked-on-tap"))).toBe("true");
  expect(await phone.page.evaluate(() => fetch("/api/session").then((r) => r.json()))).toMatchObject({
    signedIn: true,
  });
  await phone.context.close();
});

test("a link that was already used says so, instead of dropping the parent on Hoje", async ({ browser }) => {
  const email = `tio-${Date.now()}@example.com`;
  const first = await freshPhone(browser);
  await signIn(first.page, email);
  await first.context.close();

  const second = await freshPhone(browser);
  await second.page.goto(lastLinkFor(email));
  await second.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(second.page).toHaveURL(/\/sign-in\?failed=1$/);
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
  await second.page.getByText("Conta", { exact: true }).click();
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
  await phone.page.getByText("Conta", { exact: true }).click();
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
  await phone.page.getByText("Conta", { exact: true }).click();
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
  await phone.page.getByText("Conta", { exact: true }).click();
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
