import type { JournalEventKind } from "./journal-layout.ts";
import { sideLetter, t } from "./i18n.ts";
import type { DaybookEntry, EventType, Locale } from "./types.ts";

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
