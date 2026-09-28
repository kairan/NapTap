import { ActivityGlyph } from "./activity-glyph";
import type { StripDay } from "./view";

const STRIP_HOURS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

function minutePercent(minute: number): string {
  return `${(minute / 1440) * 100}%`;
}

export function DayStrip({
  day,
  showNow,
  nowMinute,
}: {
  day: StripDay;
  showNow: boolean;
  nowMinute?: number;
}) {
  return (
    <div className="daybook-day-strip">
      <div className="relative h-4">
        {STRIP_HOURS.map((hour) => (
          <span
            key={hour}
            className="absolute -translate-x-1/2 text-[10px] text-muted-foreground"
            style={{ left: minutePercent(hour * 60) }}
          >
            {hour}
          </span>
        ))}
      </div>
      <div className="relative mt-1 h-8 rounded-md bg-muted/40">
        {day.bars.map((bar, index) => (
          <div
            key={`${day.key}-bar-${index}`}
            className="absolute top-1 bottom-1 rounded-sm daybook-strip-bar-sleep"
            style={{
              left: minutePercent(bar.startMinute),
              width: minutePercent(bar.endMinute - bar.startMinute),
            }}
          />
        ))}
        {day.marks.map((mark, index) => (
          <div
            key={`${day.key}-mark-${index}`}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ left: minutePercent(mark.minute) }}
          >
            <ActivityGlyph kind={mark.kind} size="row" />
          </div>
        ))}
        {showNow && nowMinute !== undefined ? (
          <div
            className="absolute top-0 bottom-0 w-px -translate-x-1/2 bg-foreground"
            data-now-mark="true"
            style={{ left: minutePercent(nowMinute) }}
          />
        ) : null}
      </div>
    </div>
  );
}
