import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { DiaperConditionIcons } from "@/naptap/ui/diaper-icons.tsx";
import { SleepTag } from "@/naptap/ui/sleep-tag.tsx";
import { t } from "@/naptap/i18n.ts";
import type { Locale } from "@/naptap/domain/types.ts";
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
    <section className="naptap-glass naptap-list">
      {items.map((item) => (
        <div key={item.id} className={`naptap-item naptap-kind-${item.kind}${item.color}`}>
          <button type="button" className="naptap-item-open" onClick={() => onEdit(item.id)}>
            <span className="naptap-item-icon">
              <ActivityGlyph {...item.glyph} size="row" />
            </span>
            <span className="naptap-item-grow">
              {item.sleep ? (
                <span className="naptap-item-head">
                  <span className="naptap-item-title">{item.title}</span>
                  <SleepTag look={item.sleep} locale={locale} />
                </span>
              ) : (
                <span className="naptap-item-title">{item.title}</span>
              )}
              <small className="naptap-tabular">
                {item.when}
                {item.length ? (
                  <>
                    {" · "}
                    <b className="naptap-item-length">{item.length}</b>
                  </>
                ) : null}
              </small>
              {item.note ? <span className="naptap-item-note">{item.note}</span> : null}
            </span>
            {item.value ? (
              <span className="naptap-item-value">
                {item.condition ? <DiaperConditionIcons condition={item.condition} /> : null}
                {item.value}
              </span>
            ) : null}
          </button>
          {item.stop ? (
            <LogButton
              className="naptap-item-stop"
              data-action="stop-timer"
              aria-label={item.stop.label}
              glyph="stop"
              running={item.stop.running}
              onClick={() => {
                if (!item.stop) return;
                onStop(item.stop);
              }}
            />
          ) : null}
        </div>
      ))}
      <button type="button" className="naptap-more" onClick={onSeeDay}>
        {t(locale, "day.seeAll")}
      </button>
    </section>
  );
}
