import { entryEndMs, isRunning } from "@/naptap/domain/entry-span.ts";
import { targetKey } from "@/naptap/domain/reminders.ts";
import { formatShortAgo } from "@/naptap/domain/time.ts";
import type { LogEntry, Locale } from "@/naptap/domain/types.ts";
import { sideLetter, t } from "@/naptap/i18n.ts";

const keyOf = (entry: LogEntry) =>
  targetKey(entry.kind === "custom" ? { kind: "custom", typeId: entry.typeId } : { kind: entry.kind });

function timeText(entry: LogEntry, now: Date, locale: Locale): string {
  if (isRunning(entry)) return t(locale, "timer.inProgress");
  const ago = formatShortAgo(now.getTime() - entryEndMs(entry, now), locale);
  // The side the feed ended on, where the next one is suggested from.
  const side = entry.kind === "breast" ? entry.runs.at(-1)?.side : undefined;
  return side ? `${ago} · ${sideLetter(side, locale)}` : ago;
}

/**
 * What Hoje writes under each activity: how long ago it last ended ("há 1h46"), or Em curso while it
 * runs. By target key; an activity never logged has none. An entry after now has not happened yet.
 */
export function orbTimes(entries: readonly LogEntry[], now: Date, locale: Locale): ReadonlyMap<string, string> {
  const latest = new Map<string, { entry: LogEntry; endMs: number }>();
  for (const entry of entries) {
    const running = isRunning(entry);
    const endMs = running ? Infinity : entryEndMs(entry, now);
    if (!running && !(endMs <= now.getTime())) continue;
    const key = keyOf(entry);
    const known = latest.get(key);
    if (!known || endMs >= known.endMs) latest.set(key, { entry, endMs });
  }
  return new Map([...latest].map(([key, { entry }]) => [key, timeText(entry, now, locale)]));
}
