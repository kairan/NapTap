import { sleepLabelFromStartedAt, type JournalEventKind } from "./journal-layout.ts";
import { sideLetter, t, type MessageKey } from "./i18n.ts";
import { formatClock } from "./time.ts";
import type { DaybookEntry, EventType, Locale } from "./types.ts";

// "A dormir" / "Asleep" only while the timer is open. A finished sleep is a nap or a night.
export function sleepEntryTitle(open: boolean, startedAt: string, locale: Locale): string {
  if (open) return t(locale, "state.sleeping");
  return t(locale, sleepLabelFromStartedAt(startedAt) === "soneca" ? "journal.nap" : "journal.night");
}

function entryInstant(entry: DaybookEntry): Date {
  if (
    entry.kind === "sleep" ||
    entry.kind === "breast" ||
    (entry.kind === "custom" && entry.mode === "timer")
  ) {
    return new Date(entry.startedAt);
  }
  return new Date(entry.at);
}

function removeWhat(
  entry: DaybookEntry,
  locale: Locale,
  eventTypes: readonly EventType[],
): string {
  if (entry.kind === "sleep") {
    return t(locale, sleepLabelFromStartedAt(entry.startedAt) === "soneca" ? "delete.what.nap" : "delete.what.night");
  }
  if (entry.kind === "breast") return t(locale, "delete.what.feed");
  if (entry.kind === "diaper") return t(locale, "delete.what.diaper");
  if (entry.kind === "medicine") {
    const name = entry.name.trim();
    return name
      ? t(locale, "delete.what.medicineNamed").replace("{name}", name)
      : t(locale, "delete.what.medicine");
  }
  if (entry.kind === "health") {
    const title = entry.title.trim();
    return title
      ? t(locale, "delete.what.healthNamed").replace("{name}", title)
      : t(locale, "delete.what.health");
  }
  const name =
    eventTypes.find((type) => type.id === entry.typeId)?.name ?? t(locale, "eventType.add");
  return t(locale, "delete.what.custom").replace("{name}", name);
}

// One sentence, so each locale can place the clock where it reads naturally.
export function removeEntryQuestion(
  entry: DaybookEntry,
  locale: Locale,
  eventTypes: readonly EventType[],
): string {
  return t(locale, "delete.named")
    .replace("{what}", removeWhat(entry, locale, eventTypes))
    .replace("{time}", formatClock(entryInstant(entry)));
}

export function summarySleepCaption(count: number, locale: Locale): string {
  const key: MessageKey = count === 1 ? "summary.sleepOne" : "summary.sleepMany";
  return t(locale, key).replace("{n}", String(count));
}

// The name a journal row, and its accessible label, uses for an event. Breast names the
// side it ended on, and medicine and health name the entry, so two rows of one kind can
// be told apart without opening them.
export function eventRowTitle(
  entry: DaybookEntry | undefined,
  kind: JournalEventKind,
  typeId: string | undefined,
  locale: Locale,
  eventTypes: readonly EventType[],
): string {
  if (kind === "breast") {
    const base = t(locale, "orb.breast");
    const side = entry?.kind === "breast" ? entry.runs[entry.runs.length - 1]?.side : null;
    return side ? `${base} · ${sideLetter(side, locale)}` : base;
  }
  if (kind === "diaper") return t(locale, "diaper.title");
  if (kind === "medicine") {
    const name = entry?.kind === "medicine" ? entry.name.trim() : "";
    return name || t(locale, "medicine.title");
  }
  if (kind === "health") {
    const title = entry?.kind === "health" ? entry.title.trim() : "";
    return title || t(locale, "health.title");
  }
  const custom = eventTypes.find((item) => item.id === typeId);
  return custom?.name ?? t(locale, "eventType.add");
}
