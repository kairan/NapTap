import { useLayoutEffect } from "react";
import { t } from "@/naptap/i18n.ts";
import type { JournalWeekDay } from "@/naptap/domain/journal-layout.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { parseDayKey } from "@/naptap/domain/view.ts";
import { useSideScroll } from "@/naptap/ui/use-side-scroll.ts";
import { fullDateLabel, monthLabel, weekdayNames } from "./journal-labels.ts";

export function JournalWeek({
  locale,
  week,
  activeKey,
  onSelectDay,
}: {
  locale: Locale;
  week: JournalWeekDay[];
  activeKey: string;
  onSelectDay: (key: string) => void;
}) {
  const weekRef = useSideScroll(week.length);

  // The day strip scrolls sideways. A day the parent taps is already in view, so the strip stays
  // put; it only moves, by the least it takes, when the selected day is (partly) out of view,
  // as when Dia opens on today at the far end.
  // It runs before paint, so the first frame is already at the right place, and again when the
  // shell is resized (chips are a share of the strip's width, so the end moves).
  useLayoutEffect(() => {
    const reveal = () => {
      const strip = weekRef.current;
      const chip = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!strip || !chip) return;
      const edge = 16;
      const left = chip.offsetLeft - edge;
      const right = chip.offsetLeft + chip.offsetWidth + edge;
      if (left < strip.scrollLeft) strip.scrollLeft = left;
      else if (right > strip.scrollLeft + strip.clientWidth) {
        strip.scrollLeft = right - strip.clientWidth;
      }
    };
    reveal();
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, [activeKey, weekRef]);

  const weekday = weekdayNames(locale);
  const maxWeekSleep = Math.max(...week.map((item) => item.sleepMs), 0);
  return (
    <div className="naptap-journal-week" ref={weekRef} role="group" aria-label={t(locale, "day.strip")}>
      {week.map((weekDay) => {
        const d = parseDayKey(weekDay.key);
        const pressed = weekDay.key === activeKey;
        const bar =
          maxWeekSleep > 0 ? Math.min(72, Math.round((weekDay.sleepMs / maxWeekSleep) * 72)) : 0;
        // Days repeat across months, so the 1st (and the oldest day) carry the month instead of
        // the weekday; every chip is named with its full date.
        const monthStart = d.getDate() === 1 || weekDay.key === week[0].key;
        return (
          <button
            key={weekDay.key}
            type="button"
            aria-pressed={pressed}
            aria-label={fullDateLabel(d, locale)}
            className={pressed ? "naptap-journal-day is-on" : "naptap-journal-day"}
            onClick={() => onSelectDay(weekDay.key)}
          >
            <small>{monthStart ? monthLabel(d, locale) : weekday[d.getDay()]}</small>
            <b>{d.getDate()}</b>
            {weekDay.sleepMs > 0 ? <i style={{ width: `${bar}%` }} aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}
