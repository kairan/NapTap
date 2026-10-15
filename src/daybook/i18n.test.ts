import assert from "node:assert/strict";
import { test } from "vitest";
import { sideLetter, t } from "./i18n.ts";

test("navigation labels exist in Portuguese and English", () => {
  assert.equal(t("pt", "nav.home"), "Início");
  assert.equal(t("en", "nav.home"), "Home");
  assert.equal(t("pt", "nav.statistics"), "Estatísticas");
  assert.equal(t("en", "nav.statistics"), "Statistics");
  assert.equal(t("pt", "nav.summary"), "Resumo");
  assert.equal(t("en", "nav.summary"), "Summary");
  assert.equal(t("pt", "nav.timeline"), "Linha de tempo");
  assert.equal(t("en", "nav.timeline"), "Timeline");
  assert.equal(t("pt", "nav.history"), "Histórico");
  assert.equal(t("en", "nav.history"), "History");
  assert.equal(t("pt", "account.language"), "Idioma");
  assert.equal(t("en", "account.language"), "Language");
  assert.equal(t("pt", "nav.development"), "Desenvolvimento");
  assert.equal(t("en", "nav.development"), "Development");
  assert.equal(t("pt", "nav.account"), "Conta");
  assert.equal(t("en", "nav.account"), "Account");
});

test("timer verbs exist in Portuguese and English", () => {
  assert.equal(t("pt", "timer.start"), "Iniciar");
  assert.equal(t("en", "timer.start"), "Start");
  assert.equal(t("pt", "timer.stop"), "Parar");
  assert.equal(t("en", "timer.stop"), "Stop");
  assert.equal(t("pt", "timer.resume"), "Retomar");
  assert.equal(t("en", "timer.resume"), "Resume");
  assert.equal(t("pt", "timer.save"), "Guardar");
  assert.equal(t("en", "timer.save"), "Save");
  assert.equal(t("pt", "timer.inProgress"), "Em curso");
  assert.equal(t("en", "timer.inProgress"), "In progress");
  assert.equal(t("pt", "timer.inProgressEllipsis"), "Em curso...");
  assert.equal(t("en", "timer.inProgressEllipsis"), "In progress...");
});

test("prediction copy matches the spec and has no clock time", () => {
  assert.equal(t("pt", "prediction.title"), "Previsões de sono");
  assert.equal(t("en", "prediction.title"), "Sleep predictions");
  assert.equal(
    t("pt", "prediction.body"),
    "A hora da soneca segue a idade do bebé.",
  );
  assert.equal(t("en", "prediction.body"), "Nap time follows the baby's age.");
  assert.doesNotMatch(t("pt", "prediction.body"), /\d{1,2}:\d{2}/);
  assert.doesNotMatch(t("en", "prediction.body"), /\d{1,2}:\d{2}/);
});

test("diaper choices match the spec", () => {
  assert.equal(t("pt", "diaper.wet"), "Molhada");
  assert.equal(t("pt", "diaper.dirty"), "Suja");
  assert.equal(t("pt", "diaper.both"), "Ambas");
  assert.equal(t("en", "diaper.wet"), "Wet");
  assert.equal(t("en", "diaper.dirty"), "Dirty");
  assert.equal(t("en", "diaper.both"), "Both");
});

test("failure notices match the spec", () => {
  assert.equal(
    t("pt", "notice.recovered"),
    "O registo guardado não pôde ser lido e foi limpo neste telemóvel.",
  );
  assert.equal(
    t("en", "notice.recovered"),
    "The saved log could not be read, so it was cleared on this phone.",
  );
  assert.equal(
    t("pt", "notice.saveFailed"),
    "Não foi possível guardar neste telemóvel.",
  );
  assert.equal(t("en", "notice.saveFailed"), "Could not save on this phone.");
  assert.equal(
    t("pt", "notice.saveFailedRetry"),
    "Não foi possível guardar neste telemóvel. Tenta outra vez.",
  );
  assert.equal(
    t("en", "notice.saveFailedRetry"),
    "Couldn't save on this phone. Try again.",
  );
});

test("side letters are E and D in Portuguese and L and R in English", () => {
  assert.equal(sideLetter("left", "pt"), "E");
  assert.equal(sideLetter("right", "pt"), "D");
  assert.equal(sideLetter("left", "en"), "L");
  assert.equal(sideLetter("right", "en"), "R");
});

test("age labels match the spec", () => {
  assert.equal(t("pt", "age.label"), "Idade");
  assert.equal(t("en", "age.label"), "Age");
  assert.equal(t("pt", "age.weekAbbrev"), "Sem.");
  assert.equal(t("en", "age.weekAbbrev"), "Wk.");
  assert.equal(t("pt", "age.setBirthDate"), "Definir nascimento");
  assert.equal(t("en", "age.setBirthDate"), "Set birth date");
});

test("logger titles and account language choices match the spec", () => {
  assert.equal(t("pt", "sleep.title"), "A dormir");
  assert.equal(t("en", "sleep.title"), "Sleep");
  assert.equal(
    t("pt", "sleep.pastInvalid"),
    "Indica um início e um fim no passado. O fim não pode ser antes do início.",
  );
  assert.equal(
    t("en", "sleep.pastInvalid"),
    "Enter a start and an end in the past. The end cannot be before the start.",
  );
  assert.equal(t("pt", "medicine.name"), "Nome");
  assert.equal(t("en", "medicine.name"), "Name");
  assert.equal(t("pt", "delete.title"), "Remover este registo?");
  assert.equal(t("en", "delete.title"), "Remove this from the log?");
  assert.equal(t("pt", "delete.keep"), "Manter");
  assert.equal(t("en", "delete.keep"), "Keep");
  assert.equal(t("pt", "delete.remove"), "Remover");
  assert.equal(t("en", "delete.remove"), "Remove");
  assert.equal(t("pt", "breast.title"), "Amamentação");
  assert.equal(t("en", "breast.title"), "Breastfeeding");
  assert.equal(t("pt", "breast.idleLeft"), "(E) Iniciar");
  assert.equal(t("en", "breast.idleLeft"), "(L) Start");
  assert.equal(t("pt", "breast.idleRight"), "(D) Iniciar");
  assert.equal(t("en", "breast.idleRight"), "(R) Start");
  assert.equal(t("pt", "timeline.title"), "Linha de tempo");
  assert.equal(t("en", "timeline.title"), "Timeline");
  assert.equal(t("pt", "timeline.filterClear"), "Limpar filtro");
  assert.equal(t("en", "timeline.filterClear"), "Clear filter");
  assert.equal(t("pt", "locale.portuguese"), "Português");
  assert.equal(t("en", "locale.portuguese"), "Português");
  assert.equal(t("pt", "locale.english"), "English");
  assert.equal(t("en", "locale.english"), "English");
  assert.equal(t("pt", "account.devSample"), "Carregar dia de exemplo (hoje e ontem)");
  assert.equal(t("en", "account.devSample"), "Load sample day (today and yesterday)");
  assert.equal(
    t("pt", "account.devSampleConfirm"),
    "Isto substitui todos os dados locais do diário. Continuar?",
  );
  assert.equal(
    t("en", "account.devSampleConfirm"),
    "This replaces all local daybook data. Continue?",
  );
  assert.equal(t("pt", "eventType.removeConfirm"), "Remover este tipo e os seus registos?");
  assert.equal(t("en", "eventType.removeConfirm"), "Remove this type and its logged entries?");
});

test("medicine units match the spec", () => {
  assert.equal(t("pt", "unit.drops"), "gotas");
  assert.equal(t("en", "unit.drops"), "drops");
  assert.equal(t("pt", "unit.ml"), "ml");
  assert.equal(t("en", "unit.ml"), "ml");
});

test("breast side names match the completed-row spec", () => {
  assert.equal(t("pt", "breast.sideLeft"), "Esquerdo");
  assert.equal(t("en", "breast.sideLeft"), "Left");
  assert.equal(t("pt", "breast.sideRight"), "Direito");
  assert.equal(t("en", "breast.sideRight"), "Right");
});

test("discard dialog copy matches Portuguese and English", () => {
  assert.equal(t("pt", "discard.title"), "Alterações por guardar");
  assert.equal(t("pt", "discard.discard"), "Descartar");
  assert.equal(t("pt", "discard.save"), "Guardar");
  assert.equal(t("en", "discard.title"), "Unsaved changes");
  assert.equal(t("en", "discard.discard"), "Discard");
  assert.equal(t("en", "discard.save"), "Save");
});

test("day navigation labels match Portuguese and English", () => {
  assert.equal(t("pt", "date.today"), "Hoje");
  assert.equal(t("en", "date.today"), "Today");
  assert.equal(t("pt", "date.yesterday"), "Ontem");
  assert.equal(t("en", "date.yesterday"), "Yesterday");
  assert.equal(t("pt", "day.previous"), "Dia anterior");
  assert.equal(t("en", "day.previous"), "Previous day");
  assert.equal(t("pt", "day.next"), "Dia seguinte");
  assert.equal(t("en", "day.next"), "Next day");
  assert.equal(t("pt", "day.goToday"), "Ir para hoje");
  assert.equal(t("en", "day.goToday"), "Go to today");
  assert.equal(t("pt", "day.strip"), "Dia");
  assert.equal(t("en", "day.strip"), "Day");
  assert.equal(t("pt", "day.seeAll"), "Ver o dia todo");
  assert.equal(t("en", "day.seeAll"), "See the whole day");
});

test("sky undo and quick-form labels match Portuguese and English", () => {
  assert.equal(t("pt", "notice.logged"), "Registado");
  assert.equal(t("en", "notice.logged"), "Logged");
  assert.equal(t("pt", "notice.undo"), "Desfazer");
  assert.equal(t("en", "notice.undo"), "Undo");
  assert.equal(t("pt", "action.fullForm"), "Mais detalhes");
  assert.equal(t("en", "action.fullForm"), "More details");
  assert.equal(t("pt", "stats.average"), "média");
  assert.equal(t("en", "stats.average"), "average");
});

test("sky live state and action labels match Portuguese and English", () => {
  assert.equal(t("pt", "state.awake"), "Acordado");
  assert.equal(t("en", "state.awake"), "Awake");
  assert.equal(t("pt", "hint.typical"), "típico");
  assert.equal(t("en", "hint.typical"), "typical");
  assert.equal(t("pt", "action.sleep"), "Dormir agora");
  assert.equal(t("en", "action.sleep"), "Start sleep");
  assert.equal(t("pt", "state.lastFeed").replace("{time}", "2h"), "última mamada há 2h");
  assert.equal(t("en", "state.lastFeed").replace("{time}", "2h"), "last feed 2h ago");
  assert.equal(t("pt", "card.amount"), "Montante");
  assert.equal(t("en", "card.amount"), "Amount");
  assert.equal(t("pt", "sky.medicine.amount"), "Dose");
  assert.equal(t("en", "sky.medicine.amount"), "Dose");
  assert.equal(t("pt", "sky.theme.day"), "Pleno dia");
  assert.equal(t("en", "sky.theme.day"), "Daytime");
  assert.equal(t("pt", "summary.diapers"), "fraldas");
  assert.equal(t("en", "summary.diapers"), "diapers");
  assert.equal(t("pt", "action.woke"), "Acordou");
  assert.equal(t("en", "action.woke"), "Woke up");
});

test("journal labels match Portuguese and English", () => {
  assert.equal(t("pt", "journal.nap"), "Soneca");
  assert.equal(t("en", "journal.nap"), "Nap");
  assert.equal(t("pt", "journal.night"), "Noite");
  assert.equal(t("en", "journal.night"), "Night");
  assert.equal(t("pt", "journal.awakeFor"), "acordado há");
  assert.equal(t("en", "journal.awakeFor"), "awake for");
  assert.equal(t("pt", "journal.sleepOne"), "1 sono");
  assert.equal(t("en", "journal.sleepOne"), "1 sleep");
  assert.equal(t("pt", "journal.sleepMany"), "{n} sonos");
  assert.equal(t("en", "journal.sleepMany"), "{n} sleeps");
  assert.equal(t("pt", "journal.feedOne"), "1 mamada");
  assert.equal(t("en", "journal.feedOne"), "1 feed");
  assert.equal(t("pt", "journal.feedMany"), "{n} mamadas");
  assert.equal(t("en", "journal.feedMany"), "{n} feeds");
});

test("sky sleep past and medicine-again labels match Portuguese and English", () => {
  assert.equal(t("pt", "sleep.past"), "Já passou");
  assert.equal(t("en", "sleep.past"), "Already happened");
  assert.equal(t("pt", "action.medicineAgain"), "Registar de novo · {name}, {dose}");
  assert.equal(t("en", "action.medicineAgain"), "Log again · {name}, {dose}");
  assert.equal(t("pt", "orb.sleep"), "Sono");
  assert.equal(t("en", "orb.sleep"), "Sleep");
  assert.equal(t("pt", "orb.breast"), "Mamada");
  assert.equal(t("en", "orb.breast"), "Feed");
});
