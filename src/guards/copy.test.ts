import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { CONSENT_VERSION } from "@/backup/consent";
import { PRIVACY_CONTACT_EMAIL, PRIVACY_NOTE, privacyNoteText } from "@/backup/privacy-note";
import { signInEmailSubject, signInEmailText } from "@/server/mailer";
import { t, type MessageKey } from "@/naptap/i18n";

// The Portuguese is pt-PT and speaks to the parent formally ("Abra", "Escreva", "Tente"). Review
// caught "link" in the sign-in email (#74) when every screen says "ligação". Words that give
// pt-BR or English away are checked in every Portuguese string.
// \b is ASCII-only ("você" would slip past \bvocê\b), so the edges are letters in any script.
const NOT_PT_PT = /(?<!\p{L})(links?|celular(es)?|usuários?|vocês?|arquivos?|deletar|telas?)(?!\p{L})/iu;

// Keys are read from the source and the values from t(), so a value wrapped onto the next line
// is checked like any other.
function portugueseMessages(): string[] {
  const source = readFileSync(join(process.cwd(), "src/naptap/i18n.ts"), "utf8");
  const block = source.match(/^const PT[^\n]*\n([\s\S]*?)\n};/m);
  assert.ok(block, "the PT block of i18n.ts was not found");
  return [...block[1].matchAll(/^\s*"([\w.]+)":/gm)].map((m) => t("pt", m[1] as MessageKey));
}

test("the Portuguese screens use pt-PT words", () => {
  const messages = portugueseMessages();
  assert.ok(messages.length > 100);
  assert.ok(messages.every((message) => typeof message === "string" && message.length > 0));
  assert.deepEqual(
    messages.filter((message) => NOT_PT_PT.test(message)),
    [],
  );
});

test("the sign-in email uses pt-PT words", () => {
  assert.doesNotMatch(signInEmailSubject("482910"), NOT_PT_PT);
  assert.doesNotMatch(signInEmailText("482910", "https://naptap.example/privacidade"), NOT_PT_PT);
});

test("the privacy note uses pt-PT words", () => {
  const text = privacyNoteText();
  assert.ok(text.length > 10);
  assert.deepEqual(
    text.filter((paragraph) => NOT_PT_PT.test(paragraph)),
    [],
  );
});

// A parent agrees to a version. The note shows its date, and the form sends CONSENT_VERSION, so the
// two have to name the same day: a note edited without a new version would be agreed to unseen.
test("the privacy note is dated with the consent version", () => {
  const day = new Date(`${CONSENT_VERSION}T00:00:00Z`).toLocaleDateString("pt-PT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  assert.equal(PRIVACY_NOTE.version, day);
});

test("the privacy note says what the issue asked for: what, where, how long, how to delete, who to ask", () => {
  const text = privacyNoteText().join("\n");
  for (const required of [/dados de saúde/, /Frankfurt/, /União Europeia/, /até apagar a conta/, /Apagar a conta/, /CNPD/]) {
    assert.match(text, required);
  }
  assert.ok(text.includes(PRIVACY_CONTACT_EMAIL));
});

// The gaps a GDPR read of the note found (2026-11-04): the parent speaks for the child, the
// processors and their US access are named, the rights list is whole, and the hash of a network is
// not called irreversible (an unsalted hash of an IPv4 address can be checked against it).
test("the privacy note names parental responsibility, the processors, transfers and every right", () => {
  const text = privacyNoteText().join("\n");
  for (const required of [
    /responsabilidade parental/,
    /subcontratantes/,
    /Estados Unidos/,
    /cláusulas contratuais-tipo/,
    /limitação do tratamento/,
    /opcional/,
    /decisões automatizadas/,
    /email da conta/,
    // Art. 13(1)(e): the processors by name, not as "fornecedores".
    /Neon/,
    /Vercel/,
    /Resend/,
    // The sign-in cooldown keeps a hash of the address too.
    /resumo \(hash\) do email/,
  ]) {
    assert.match(text, required);
  }
  assert.doesNotMatch(text, /irrevers/i);
  assert.match(t("pt", "cloud.consent"), /responsabilidade parental/);
  assert.match(t("en", "cloud.consent"), /parental responsibility/);
});

test("the sign-in email links the privacy note on the site that sent it", () => {
  const text = signInEmailText("482910", "https://naptap.example/privacidade");
  assert.match(text, /^https:\/\/naptap\.example\/privacidade$/m);
});

test("the word check sees accented words and not their neighbours", () => {
  for (const bad of ["Você pode", "para você,", "vocês", "Clique neste link.", "o celular"]) {
    assert.match(bad, NOT_PT_PT, bad);
  }
  for (const good of ["ligação", "telemóvel", "Escreva este código no NapTap."]) {
    assert.doesNotMatch(good, NOT_PT_PT, good);
  }
});
