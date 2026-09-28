import type { Locale, Side } from "./types.ts";

export type MessageKey =
  | "nav.home"
  | "nav.statistics"
  | "nav.timeline"
  | "nav.development"
  | "nav.account"
  | "timer.start"
  | "timer.stop"
  | "timer.resume"
  | "timer.save"
  | "timer.inProgress"
  | "timer.inProgressEllipsis"
  | "prediction.title"
  | "prediction.body"
  | "diaper.wet"
  | "diaper.dirty"
  | "diaper.both"
  | "notice.recovered"
  | "notice.saveFailed"
  | "age.label"
  | "age.weekAbbrev"
  | "age.setBirthDate"
  | "sleep.title"
  | "breast.title"
  | "breast.idleLeft"
  | "breast.idleRight"
  | "breast.sideLeft"
  | "breast.sideRight"
  | "timeline.title"
  | "locale.portuguese"
  | "locale.english"
  | "unit.drops"
  | "unit.ml";

const PT: Record<MessageKey, string> = {
  "nav.home": "Início",
  "nav.statistics": "Estatísticas",
  "nav.timeline": "Linha de tempo",
  "nav.development": "Desenvolvimento",
  "nav.account": "Conta",
  "timer.start": "Iniciar",
  "timer.stop": "Parar",
  "timer.resume": "Retomar",
  "timer.save": "Guardar",
  "timer.inProgress": "Em curso",
  "timer.inProgressEllipsis": "Em curso...",
  "prediction.title": "Previsões de sono",
  "prediction.body": "A hora da soneca segue a idade do bebé.",
  "diaper.wet": "Molhada",
  "diaper.dirty": "Suja",
  "diaper.both": "Ambas",
  "notice.recovered":
    "O registo guardado não pôde ser lido e foi limpo neste telemóvel.",
  "notice.saveFailed": "Não foi possível guardar neste telemóvel.",
  "age.label": "Idade",
  "age.weekAbbrev": "Sem.",
  "age.setBirthDate": "Definir nascimento",
  "sleep.title": "A dormir",
  "breast.title": "Amamentação",
  "breast.idleLeft": "(E) Iniciar",
  "breast.idleRight": "(D) Iniciar",
  "breast.sideLeft": "Esquerdo",
  "breast.sideRight": "Direito",
  "timeline.title": "Linha de tempo",
  "locale.portuguese": "Português",
  "locale.english": "English",
  "unit.drops": "gotas",
  "unit.ml": "ml",
};

const EN: Record<MessageKey, string> = {
  "nav.home": "Home",
  "nav.statistics": "Statistics",
  "nav.timeline": "Timeline",
  "nav.development": "Development",
  "nav.account": "Account",
  "timer.start": "Start",
  "timer.stop": "Stop",
  "timer.resume": "Resume",
  "timer.save": "Save",
  "timer.inProgress": "In progress",
  "timer.inProgressEllipsis": "In progress...",
  "prediction.title": "Sleep predictions",
  "prediction.body": "Nap time follows the baby's age.",
  "diaper.wet": "Wet",
  "diaper.dirty": "Dirty",
  "diaper.both": "Both",
  "notice.recovered":
    "The saved log could not be read, so it was cleared on this phone.",
  "notice.saveFailed": "Could not save on this phone.",
  "age.label": "Age",
  "age.weekAbbrev": "Wk.",
  "age.setBirthDate": "Set birth date",
  "sleep.title": "Sleep",
  "breast.title": "Breastfeeding",
  "breast.idleLeft": "(L) Start",
  "breast.idleRight": "(R) Start",
  "breast.sideLeft": "Left",
  "breast.sideRight": "Right",
  "timeline.title": "Timeline",
  "locale.portuguese": "Português",
  "locale.english": "English",
  "unit.drops": "drops",
  "unit.ml": "ml",
};

const MESSAGES: Record<Locale, Record<MessageKey, string>> = {
  pt: PT,
  en: EN,
};

export function t(locale: Locale, key: MessageKey): string {
  return MESSAGES[locale][key];
}

export function sideLetter(side: Side, locale: Locale): string {
  if (locale === "pt") return side === "left" ? "E" : "D";
  return side === "left" ? "L" : "R";
}
