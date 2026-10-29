import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { signInEmailText } from "@/backup/server/mailer";

// The Portuguese is pt-PT and speaks to the parent formally ("Abra", "Escreva", "Tente"). Review
// caught "link" in the sign-in email (#74) when every screen says "ligação". Words that give
// pt-BR or English away are checked in every Portuguese string.
const NOT_PT_PT = /\b(link|links|celular|usuário|usuários|você|arquivo|arquivos|deletar|tela)\b/i;

function portugueseMessages(): string[] {
  const source = readFileSync(join(process.cwd(), "src/daybook/i18n.ts"), "utf8");
  const block = source.match(/^const PT[^\n]*\n([\s\S]*?)\n};/m);
  assert.ok(block, "the PT block of i18n.ts was not found");
  return [...block[1].matchAll(/^\s*"[\w.]+": (".*"),?$/gm)].map((m) => JSON.parse(m[1]) as string);
}

test("the Portuguese screens use pt-PT words", () => {
  const messages = portugueseMessages();
  assert.ok(messages.length > 100);
  assert.deepEqual(
    messages.filter((message) => NOT_PT_PT.test(message)),
    [],
  );
});

test("the sign-in email uses pt-PT words", () => {
  assert.doesNotMatch(signInEmailText("https://naptap.example/x"), NOT_PT_PT);
});
