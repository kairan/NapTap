import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/daybook/ui/activity-glyph";
import { t } from "@/daybook/i18n.ts";
import type { Locale } from "@/daybook/domain/types.ts";
import type { RecentItem } from "./recent-items.ts";

export function RecentList({
  locale,
  items,
  onEdit,
  onStop,
  onSeeDay,
}: {
  locale: Locale;
  items: RecentItem[];
  onEdit: (id: string) => void;
  onStop: (stop: NonNullable<RecentItem["stop"]>) => void;
  onSeeDay: () => void;
}) {
  return (
    <section className="sky-glass sky-list">
      {items.map((item) => (
        <div key={item.id} className={`sky-li sky-k-${item.kind}${item.color}`}>
          <button type="button" className="sky-li-open" onClick={() => onEdit(item.id)}>
            <span className="sky-li-ic">
              <ActivityGlyph {...item.glyph} size="row" />
            </span>
            <span className="sky-li-grow">
              {item.title}
              <small className="sky-tabular">{item.when}</small>
            </span>
            {item.value ? <span className="sky-li-val">{item.value}</span> : null}
          </button>
          {item.stop ? (
            <LogButton
              className="sky-li-stop"
              data-action="stop-timer"
              aria-label={item.stop.label}
              glyph="stop"
              running
              onClick={() => {
                if (!item.stop) return;
                onStop(item.stop);
              }}
            />
          ) : null}
        </div>
      ))}
      <button type="button" className="sky-more" onClick={onSeeDay}>
        {t(locale, "day.seeAll")}
      </button>
    </section>
  );
}
