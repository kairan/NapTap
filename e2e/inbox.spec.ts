import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// The assistant inbox (ADR 0002) on the server with both flags on. A parent signs in and
// makes the assistant key; the assistant (a plain HTTP caller with the key, no cookies)
// posts two entries; the phone adds them to the log.
const OUTBOX = ".data/e2e-outbox.txt";

// Sign-in emails are limited per network: this file's phone gets an address of its own, apart
// from cloud.spec.ts (the dev server reads x-forwarded-for; on Vercel the platform sets it).
test.use({ extraHTTPHeaders: { "x-forwarded-for": `203.0.113.${1 + Math.floor(Math.random() * 250)}` } });

function lastCodeFor(email: string): string {
  const lines = readFileSync(OUTBOX, "utf8").trim().split("\n");
  const line = lines.reverse().find((entry) => entry.startsWith(`${email} `));
  if (!line) throw new Error(`no sign-in code for ${email}`);
  return line.slice(email.length + 1);
}

async function signInAndMakeKey(page: Page, email: string): Promise<string> {
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText(`Enviámos um código para ${email}`)).toBeVisible();
  await page.getByLabel("Código", { exact: true }).fill(lastCodeFor(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Criar chave do assistente" })).toBeVisible();
  await page.getByRole("button", { name: "Criar chave do assistente" }).click();
  const key = (await page.getByTestId("assistant-key").textContent()) ?? "";
  expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
  await page.getByRole("button", { name: "Já guardei a chave" }).click();
  await expect(page.getByTestId("assistant-key")).toHaveCount(0);
  return key;
}

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

// The server rejects an instant in the future, so the seeds below cannot be moved past
// midnight; they stay on yesterday's list, and "Hoje" is empty, for a run in the first minutes
// of the day. The offsets are kept short to make that window small, and the test skips in it.
const FIRST_MINUTES_OF_THE_DAY = 20;
const justAfterMidnight = () => Date.now() - new Date().setHours(0, 0, 0, 0) < FIRST_MINUTES_OF_THE_DAY * 60_000;
const JUST_AFTER_MIDNIGHT_REASON = "the entries it seeds would land on yesterday's list";

test("the assistant posts two entries with its key and the phone adds them", async ({ page, request }) => {
  test.skip(justAfterMidnight(), JUST_AFTER_MIDNIGHT_REASON);
  const key = await signInAndMakeKey(page, `assistente-${Date.now()}@example.com`);
  const feedId = crypto.randomUUID();
  const diaperId = crypto.randomUUID();

  const headers = { Authorization: `Bearer ${key}` };
  // The key is not a session: it cannot read the copy.
  expect((await request.get("/api/backup", { headers })).status()).toBe(401);
  const feedStart = minutesAgo(16);
  const feedEnd = minutesAgo(1);
  const body = {
    items: [
        {
          id: feedId,
          heard: "mamou 15 minutos",
          entry: {
            id: feedId,
            kind: "breast",
            startedAt: feedStart,
            endedAt: feedEnd,
            runs: [{ side: "left", startedAt: feedStart, endedAt: feedEnd }],
          },
        },
        {
          id: diaperId,
          entry: { id: diaperId, kind: "diaper", at: feedEnd, condition: "wet" },
        },
      ],
  };
  const posted = await request.post("/api/inbox", { headers, data: body });
  expect(posted.status()).toBe(200);
  expect(await posted.json()).toEqual({
    items: [
      { id: feedId, status: "stored" },
      { id: diaperId, status: "stored" },
    ],
  });
  // The same POST again is a no-op.
  const again = await request.post("/api/inbox", { headers, data: body });
  expect((await again.json()).items.map((item: { status: string }) => item.status)).toEqual(["duplicate", "duplicate"]);

  // The phone looks when the app comes back to the foreground.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const toast = page.getByTestId("assistant-toast");
  await expect(toast).toContainText("Amamentação");
  await expect(toast).toContainText("Fralda");

  await page.getByText("Hoje", { exact: true }).click();
  const diaperRow = page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ });
  await expect(diaperRow).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Amamentação · E \d{2}:\d{2} – \d{2}:\d{2} · 15min$/ })).toHaveCount(1);

  // They are in the log on this phone, not only on screen.
  await page.reload();
  await expect(page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Molhada$/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Amamentação · E \d{2}:\d{2} – \d{2}:\d{2} · 15min$/ })).toHaveCount(1);

  // Conta lists what the assistant sent, and the key is no longer shown.
  await page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await expect(page.getByTestId("assistant-recent")).toContainText("mamou 15 minutos");
  await expect(page.getByTestId("naptap-assistant")).toContainText("O assistente tem uma chave");
});

test("Desfazer removes what the assistant added, and a retry of the same id does not bring it back", async ({
  page,
  request,
}) => {
  test.skip(justAfterMidnight(), JUST_AFTER_MIDNIGHT_REASON);
  const key = await signInAndMakeKey(page, `desfazer-${Date.now()}@example.com`);
  const id = crypto.randomUUID();
  const body = { items: [{ id, entry: { id, kind: "diaper", at: minutesAgo(1), condition: "dirty" } }] };
  const headers = { Authorization: `Bearer ${key}` };
  expect((await request.post("/api/inbox", { headers, data: body })).status()).toBe(200);

  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.getByText("Hoje", { exact: true }).click();
  await expect(page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Suja$/ })).toHaveCount(1);
  await page.getByTestId("assistant-toast").getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByRole("button", { name: /^Fralda \d{2}:\d{2} Suja$/ })).toHaveCount(0);

  const retry = await request.post("/api/inbox", { headers, data: body });
  expect((await retry.json()).items).toEqual([{ id, status: "duplicate" }]);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await expect(page.getByTestId("assistant-recent")).toContainText("Desfeita");
  await expect(page.getByRole("button", { name: /^Fralda/ })).toHaveCount(0);
});

test("a key that could not be made says so, and Tentar outra vez makes it", async ({ page }) => {
  const email = `chave-${Date.now()}@example.com`;
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Conta", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText(`Enviámos um código para ${email}`)).toBeVisible();
  await page.getByLabel("Código", { exact: true }).fill(lastCodeFor(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Criar chave do assistente" })).toBeVisible();

  // The server action does not get through, as offline.
  let down = true;
  await page.route("**/*", (route) =>
    down && route.request().method() === "POST" && route.request().headers()["next-action"]
      ? route.abort()
      : route.fallback(),
  );
  const assistant = page.getByTestId("naptap-assistant");
  await assistant.getByRole("button", { name: "Criar chave do assistente" }).click();
  await expect(assistant.getByRole("alert")).toContainText("Não foi possível");
  await expect(page.getByTestId("assistant-key")).toHaveCount(0);

  down = false;
  await assistant.getByRole("button", { name: "Tentar outra vez" }).click();
  await expect(page.getByTestId("assistant-key")).toHaveText(/^[A-Za-z0-9_-]{43}$/);
  await expect(assistant.getByRole("alert")).toHaveCount(0);
});
