import { Droplets, Moon, Pill, Sun, Thermometer } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { EVENT_ICON } from "./activity-glyph";
import { t } from "./i18n.ts";
import { formatClockAtMinute } from "./time.ts";
import type { EventType, Locale } from "./types.ts";
import type { StripBar, StripDay, StripMark } from "./view";

const STRIP_HOURS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

const POINT_ICON: Partial<Record<StripMark["kind"], LucideIcon>> = {
  medicine: Pill,
  diaper: Droplets,
  health: Thermometer,
};

// What the strip says about each bar and mark when it is asked to: its kind and its times, as
// text, so that the strip never relies on colour alone. Without it the strip stays as drawn.
export type StripLabels = { locale: Locale; eventTypes: readonly EventType[] };

function joinLabelParts(parts: string[]): string {
  return parts.filter((part) => part.length > 0).join(", ");
}

function spanLabel(
  name: string,
  startMinute: number,
  endMinute: number | null,
  open: boolean,
  locale: Locale,
): string {
  const start = formatClockAtMinute(startMinute);
  if (open) {
    return joinLabelParts([name, start, t(locale, "timer.inProgress")]);
  }
  if (endMinute === null) {
    return joinLabelParts([name, start]);
  }
  const range = `${start} – ${formatClockAtMinute(endMinute)}`;
  return joinLabelParts([name, range]);
}

function markName(mark: StripMark, labels: StripLabels): string {
  if (mark.kind === "custom") {
    return (
      labels.eventTypes.find((type) => type.id === mark.typeId)?.name ??
      t(labels.locale, "eventType.add")
    );
  }
  return t(labels.locale, `orb.${mark.kind}`);
}

function labelProps(label: string | undefined) {
  return label === undefined ? {} : { role: "img" as const, "aria-label": label };
}

function minutePercent(minute: number): string {
  return `${(minute / 1440) * 100}%`;
}

function drawDelay(minute: number): string {
  return `${(minute / 1440) * 0.35}s`;
}

function CribIcon() {
  return (
    <svg
      viewBox="0 0 20 14"
      className="h-3 w-4"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="1.4" y="2.4" width="17.2" height="9.4" rx="1.8" strokeWidth="1.35" />
      <path d="M1.4 5.2h17.2" strokeWidth="1.15" />
      <path d="M6.2 5.2v6.4M10 5.2v6.4M13.8 5.2v6.4" strokeWidth="1.15" />
    </svg>
  );
}

function sleepClass(bar: StripBar): string {
  const edge =
    bar.startMinute <= 0
      ? " from-edge"
      : bar.endMinute >= 1440
        ? " to-edge"
        : "";
  return `daybook-strip-bar-sleep absolute bottom-1.5 flex items-center justify-center${
    bar.open ? " is-open" : ""
  }${edge}`;
}

export function DayStrip({
  day,
  showNow,
  nowMinute,
  labels,
}: {
  day: StripDay;
  showNow: boolean;
  nowMinute?: number;
  labels?: StripLabels;
}) {
  const spans = day.marks.filter(
    (mark) => mark.kind === "breast" && mark.endMinute !== null,
  );
  const points = day.marks.filter((mark) => mark.endMinute === null);

  return (
    <div className="daybook-day-strip relative -mx-4 overflow-hidden">
      <div
        className="daybook-strip-shade pointer-events-none absolute inset-y-0 left-0"
        style={{ width: minutePercent(1.6 * 60) }}
      />
      <div
        className="daybook-strip-shade pointer-events-none absolute inset-y-0 right-0"
        style={{ left: minutePercent(20.6 * 60) }}
      />

      <div className="relative h-5">
        {STRIP_HOURS.map((hour) => (
          <span
            key={hour}
            className="daybook-strip-hour absolute top-0.5 -translate-x-1/2 text-[10px] leading-none text-[#9aa3ad]"
            style={{ left: minutePercent(hour * 60) }}
          >
            {hour}
          </span>
        ))}
        <Moon
          className="daybook-strip-phase absolute top-0.5 size-3.5 -translate-x-1/2 text-white/80"
          style={{ left: minutePercent(3.05 * 60) }}
          aria-hidden="true"
        />
        <Sun
          className="daybook-strip-phase absolute top-0.5 size-3.5 -translate-x-1/2 text-white/80"
          style={{ left: minutePercent(13 * 60) }}
          aria-hidden="true"
        />
        <Moon
          className="daybook-strip-phase absolute top-0.5 size-3.5 -translate-x-1/2 text-white/80"
          style={{ left: minutePercent(21.05 * 60) }}
          aria-hidden="true"
        />
      </div>

      <div className="relative h-[4.35rem]">
        {STRIP_HOURS.map((hour) => (
          <div
            key={`grid-${hour}`}
            className="daybook-strip-grid pointer-events-none absolute top-0 bottom-0 -translate-x-1/2"
            style={{ left: minutePercent(hour * 60) }}
          />
        ))}

        {day.bars.map((bar, index) => (
          <div
            key={`${day.key}-bar-${index}`}
            className={sleepClass(bar)}
            data-open={bar.open ? "true" : undefined}
            data-strip-icon={bar.icon ? "true" : undefined}
            {...labelProps(
              labels &&
                spanLabel(
                  t(labels.locale, "orb.sleep"),
                  bar.startMinute,
                  bar.endMinute,
                  bar.open,
                  labels.locale,
                ),
            )}
            style={{
              left: minutePercent(bar.startMinute),
              width: minutePercent(Math.max(bar.endMinute - bar.startMinute, 0)),
              animationDelay: drawDelay(bar.startMinute),
            }}
          >
            {bar.icon ? <CribIcon /> : null}
          </div>
        ))}

        {spans.map((mark, index) => (
          <div
            key={`${day.key}-span-${index}`}
            className="daybook-strip-breast absolute bottom-1.5"
            {...labelProps(
              labels &&
                spanLabel(
                  markName(mark, labels),
                  mark.minute,
                  mark.endMinute,
                  false,
                  labels.locale,
                ),
            )}
            style={{
              left: minutePercent(mark.minute),
              width: minutePercent(
                Math.max((mark.endMinute ?? mark.minute) - mark.minute, 0),
              ),
              animationDelay: drawDelay(mark.minute),
            }}
          />
        ))}

        {day.marks
          .filter((mark) => mark.kind === "custom" && mark.endMinute !== null)
          .map((mark, index) => {
            const Icon = EVENT_ICON[mark.icon ?? "star"];
            const length = (mark.endMinute ?? mark.minute) - mark.minute;
            const edge =
              mark.minute <= 0 ? " from-edge" : (mark.endMinute ?? 0) >= 1440 ? " to-edge" : "";
            return (
              <div
                key={`${day.key}-custom-span-${index}`}
                className={`daybook-strip-custom daybook-strip-mark-icon-${mark.icon ?? "star"} absolute bottom-1.5 flex items-center justify-center${
                  mark.open ? " is-open" : ""
                }${edge}`}
                {...labelProps(
                  labels &&
                    spanLabel(
                      markName(mark, labels),
                      mark.minute,
                      mark.endMinute,
                      Boolean(mark.open),
                      labels.locale,
                    ),
                )}
                style={{
                  left: minutePercent(mark.minute),
                  width: minutePercent(Math.max(length, 0)),
                  animationDelay: drawDelay(mark.minute),
                }}
              >
                {mark.open || length >= 55 ? <Icon className="size-3.5" aria-hidden="true" /> : null}
              </div>
            );
          })}

        {points.map((mark, index) => {
          const Icon = mark.kind === "custom" ? EVENT_ICON[mark.icon ?? "star"] : POINT_ICON[mark.kind];
          if (!Icon) return null;
          const tone =
            mark.kind === "custom"
              ? `daybook-strip-mark-icon-${mark.icon ?? "star"}`
              : `daybook-strip-mark-${mark.kind}`;
          return (
            <div
              key={`${day.key}-mark-${index}`}
              className={`daybook-strip-mark ${tone} absolute top-1 -translate-x-1/2`}
              {...labelProps(
                labels &&
                  spanLabel(markName(mark, labels), mark.minute, null, false, labels.locale),
              )}
              style={{
                left: minutePercent(mark.minute),
                animationDelay: drawDelay(mark.minute),
              }}
            >
              <Icon className="size-5" aria-hidden="true" />
            </div>
          );
        })}

      </div>

      {showNow && nowMinute !== undefined ? (
        <div
          className="daybook-strip-now absolute bottom-0 -translate-x-1/2"
          data-now-mark="true"
          style={{ left: minutePercent(nowMinute) }}
        />
      ) : null}
    </div>
  );
}
