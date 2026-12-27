import type { JournalEventKind } from "./journal-layout.ts";
import { entryStartMs } from "./entry-span.ts";
import { sleepKindOf } from "./log/sleep.ts";
import { fill, sideLetter, t } from "@/naptap/i18n.ts";
import { formatClock } from "./time.ts";
import { measureLabel } from "./view.ts";
import type { LogEntry, EventType, Locale, SleepEntry } from "./types.ts";

// "A dormir" / "Asleep" only while the timer is open. A finished sleep is a nap or a night.
export function sleepEntryTitle(
  open: boolean,
  entry: Pick<SleepEntry, "startedAt" | "sleepKind">,
  locale: Locale,
): string {
  if (open) return t(locale, "state.sleeping");
  return t(locale, sleepKindOf(entry) === "nap" ? "journal.nap" : "journal.night");
}

/**
 * A sleep's name where its Dia, Noite or Ativo tag stands beside it: the tag already says the night,
 * so the name says Sono. Without the tag, `sleepEntryTitle` keeps Noite.
 */
export function taggedSleepTitle(
  sleep: { kind: "nap" | "night"; running: boolean },
  locale: Locale,
): string {
  if (sleep.running) return t(locale, "state.sleeping");
  return t(locale, sleep.kind === "nap" ? "journal.nap" : "orb.sleep");
}

function removeWhat(
  entry: LogEntry,
  locale: Locale,
  eventTypes: readonly EventType[],
): string {
  if (entry.kind === "sleep") return t(locale, "delete.what.sleep");
  if (entry.kind === "breast") return t(locale, "delete.what.feed");
  if (entry.kind === "diaper") return t(locale, "delete.what.diaper");
  if (entry.kind === "medicine") {
    const name = entry.name.trim();
    return name
      ? fill(t(locale, "delete.what.medicineNamed"), { name })
      : t(locale, "delete.what.medicine");
  }
  if (entry.kind === "health") {
    const title = entry.title.trim();
    return title
      ? fill(t(locale, "delete.what.healthNamed"), { name: title })
      : t(locale, "delete.what.health");
  }
  const name =
    eventTypes.find((type) => type.id === entry.typeId)?.name ?? t(locale, "eventType.add");
  return fill(t(locale, "delete.what.custom"), { name });
}

// One sentence, so each locale can place the clock where it reads naturally.
export function removeEntryQuestion(
  entry: LogEntry,
  locale: Locale,
  eventTypes: readonly EventType[],
): string {
  return fill(t(locale, "delete.named"), {
    what: removeWhat(entry, locale, eventTypes),
    time: formatClock(new Date(entryStartMs(entry))),
  });
}

// The name a journal row, and its accessible label, uses for an event. Breast names the
// side it ended on, and medicine and health name the entry, so two rows of one kind can
// be told apart without opening them.
export function eventRowTitle(
  entry: LogEntry | undefined,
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
  const name = custom?.name ?? t(locale, "eventType.add");
  // An amount names the entry the way a side names a feed: "Biberão · 120 ml".
  return entry?.kind === "custom" && entry.amount ? `${name} · ${measureLabel(entry.amount, locale)}` : name;
}

/**
 * The title of the page left behind when its entry was removed elsewhere: the entry's own name, as
 * its row read. A custom entry whose type went too has no name left, so it reads "Removido".
 */
export function goneTitle(entry: LogEntry, locale: Locale, eventTypes: readonly EventType[]): string {
  if (entry.kind === "sleep") return t(locale, "orb.sleep");
  if (entry.kind === "custom" && !eventTypes.some((type) => type.id === entry.typeId)) {
    return t(locale, "form.goneTitle");
  }
  return eventRowTitle(entry, entry.kind, entry.kind === "custom" ? entry.typeId : undefined, locale, eventTypes);
}
