import { feedPhase } from "@/naptap/domain/feed-phase.ts";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { eventRowTitle, taggedSleepTitle } from "@/naptap/domain/event-title.ts";
import { isRunning, isTimed } from "@/naptap/domain/entry-span.ts";
import type { DayJournal, JournalEventKind } from "@/naptap/domain/journal-layout.ts";
import { t } from "@/naptap/i18n.ts";
import { openBreast } from "@/naptap/domain/log/breast.ts";
import { openSleep, sleepActiveMs, sleepKindOf } from "@/naptap/domain/log/sleep.ts";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import { formatDuration, formatSummaryDuration } from "@/naptap/domain/time.ts";
import type {
  ActivityKind,
  DiaperCondition,
  LogEntry,
  LogState,
  EventIcon,
  Locale,
} from "@/naptap/domain/types.ts";
import type { SleepLook } from "@/naptap/ui/activity-glyph.tsx";
import { recentValueLabel, timeSpan } from "./labels.ts";

export type RecentItem = {
  id: string;
  minute: number;
  // "10:18" for an instant; "10:18 – 10:52" or "10:18 – Em curso" for a timed row.
  when: string;
  title: string;
  kind: JournalEventKind | "sleep";
  // " naptap-color-…" for a custom type with a colour, else "".
  color: string;
  glyph:
    | { kind: Exclude<ActivityKind, "sleep"> }
    | { kind: "sleep"; sleep: SleepLook }
    | { kind: "custom"; icon: EventIcon };
  // A sleep's kind and whether it runs, for its glyph and its Dia, Noite or Ativo tag; null for
  // every other row.
  sleep: SleepLook | null;
  // How long a finished row lasted, written beside its times; "" while it runs and for an instant.
  length: string;
  // At the row's end: a running timer's count, or what an instant holds.
  value: string;
  // What a diaper held, drawn beside its value; null for every other row.
  condition: DiaperCondition | null;
  // The quick action that ends this row, for a timer that is still running.
  // `running` is false on a paused feed: its stop button does not pulse.
  stop: { action: QuickAction; label: string; orb: string; running: boolean } | null;
};

function placeValue(entry: LogEntry | undefined, value: string): Pick<RecentItem, "length" | "value"> {
  const finished = entry !== undefined && isTimed(entry) && !isRunning(entry);
  return finished ? { length: value, value: "" } : { length: "", value };
}

// Today's list holds every row of the day, newest first; the page scrolls when it is longer than
// the screen. `rowValues` holds the value label of each home row, by entry id.
export function recentItems(
  store: LogState,
  journal: DayJournal,
  today: Date,
  nowDate: Date,
  locale: Locale,
  rowValues: ReadonlyMap<string, string>,
): RecentItem[] {
  const items: RecentItem[] = [];
  const runningSleepId = openSleep(store)?.id ?? null;
  const openFeed = openBreast(store);
  for (const block of journal.sleepBlocks) {
    const entry = store.entries.find((item) => item.id === block.id);
    // A night that began yesterday is clipped to midnight in the journal. The row keeps its
    // real start, so its length is the whole sleep's too: "19:00 – 04:19" reads 9h 19min.
    const carriedOver =
      entry?.kind === "sleep" && Date.parse(entry.startedAt) < today.getTime();
    // Less the pause, and a running one counts seconds.
    const wholeMs = carriedOver && entry?.kind === "sleep" ? sleepActiveMs(entry, nowDate) : 0;
    // As the row is titled: the parent's mark, or the start hour while it has none.
    const sleep: SleepLook = {
      kind: entry?.kind === "sleep" ? sleepKindOf(entry) : block.kind,
      running: block.open,
    };
    const value = carriedOver
      ? block.open
        ? formatDuration(wholeMs, locale)
        : formatSummaryDuration(wholeMs)
      : recentValueLabel(entry, rowValues.get(block.id) ?? "", nowDate, locale);
    items.push({
      id: block.id,
      minute: block.startMinute,
      when: timeSpan(
        carriedOver && entry
          ? new Date(entry.startedAt)
          : new Date(block.startMs),
        entry,
        locale,
      ),
      title: taggedSleepTitle(sleep, locale),
      kind: "sleep",
      color: "",
      glyph: { kind: "sleep", sleep },
      sleep,
      condition: null,
      ...placeValue(entry, value),
      stop:
        block.id === runningSleepId
          ? { action: { type: "stop-sleep" }, label: t(locale, "action.woke"), orb: "sleep", running: true }
          : null,
    });
  }
  for (const row of journal.eventRows) {
    const kind = row.kind;
    const entry = store.entries.find((item) => item.id === row.id);
    const title = eventRowTitle(entry, kind, row.typeId, locale, store.eventTypes);
    const type = kind === "custom" ? store.eventTypes.find((item) => item.id === row.typeId) : undefined;
    items.push({
      id: row.id,
      minute: row.minute,
      when: timeSpan(new Date(row.atMs), entry, locale),
      title,
      kind,
      color: kind === "custom" ? colorClass(type) : "",
      glyph: kind === "custom" ? { kind: "custom", icon: type?.icon ?? "star" } : { kind },
      sleep: null,
      ...placeValue(entry, recentValueLabel(entry, rowValues.get(row.id) ?? "", nowDate, locale)),
      condition: entry?.kind === "diaper" ? entry.condition : null,
      stop:
        openFeed && row.id === openFeed.id
          ? {
              action: { type: "end-feed" },
              label: t(locale, "action.end"),
              orb: "breast",
              running: feedPhase(openFeed).phase === "running",
            }
          : entry?.kind === "custom" && entry.mode === "timer" && entry.endedAt === null
            ? {
                action: { type: "stop-custom", typeId: entry.typeId },
                label: t(locale, "timer.stop"),
                orb: `custom:${entry.typeId}`,
                running: true,
              }
            : null,
    });
  }
  items.sort((a, b) => b.minute - a.minute);
  return items;
}
