"use client";

import { EventGlyph, type EventTone, toneForMarker } from "@/components/event-glyph";
import { type ClockArc, type ClockMarker, polarPoint } from "@/lib/clock";
import { cn } from "@/lib/utils";

const CX = 100;
const CY = 100;
const RING = 72;

export function DayClock({
  arcs,
  markers,
  eyebrow,
  title,
  subtitle,
  live = false,
  liveTone = "nap",
  onSelect,
}: {
  arcs: ClockArc[];
  markers: ClockMarker[];
  eyebrow: string;
  title: string;
  subtitle: string;
  live?: boolean;
  liveTone?: EventTone;
  onSelect?: (entryId: string) => void;
}) {
  const now = markers.find((marker) => marker.kind === "now");
  const nowPoint = now ? polarPoint(now.fraction, RING) : null;
  const visible = markers.filter((marker) => marker.kind !== "now");

  return (
    <div className="relative aspect-square w-[min(100cqw,100cqh)]">
      <svg viewBox="0 0 200 200" className="absolute inset-0 size-full">
        <circle
          cx={CX}
          cy={CY}
          r={RING}
          fill="none"
          pointerEvents="none"
          className="stroke-[color-mix(in_oklch,var(--foreground)_10%,transparent)]"
          strokeWidth="6"
        />
        {arcs.map((arc) => {
          const length = arc.open ? Math.max(arc.lengthFraction, 0.012) : arc.lengthFraction;
          const path = describeArc(arc.startFraction, length);
          const arcColor =
            arc.sleepKind === "night" ? "stroke-[var(--event-bed)]" : "stroke-[var(--event-nap)]";
          return (
            <g key={arc.id}>
              <path
                d={path}
                fill="none"
                strokeWidth="11"
                strokeLinecap="round"
                pointerEvents="none"
                className={cn(arcColor, arc.open && "opacity-95")}
              />
              <path
                d={path}
                fill="none"
                strokeWidth="28"
                strokeLinecap="round"
                className={cn(
                  arc.sleepKind === "night"
                    ? "stroke-[var(--event-bed)]/[0.01]"
                    : "stroke-[var(--event-nap)]/[0.01]",
                  onSelect && "cursor-pointer",
                )}
                onClick={() => onSelect?.(arc.entryId)}
              />
            </g>
          );
        })}
        {nowPoint ? (
          <circle
            cx={nowPoint.x}
            cy={nowPoint.y}
            r="2.4"
            pointerEvents="none"
            className="fill-foreground"
          />
        ) : null}
      </svg>

      {visible.map((marker) => {
        const icon = polarPoint(marker.fraction, RING);
        const label = polarPoint(marker.fraction, 90);
        const glyph = (
          <EventGlyph
            tone={toneForMarker(marker.kind)}
            predicted={marker.predicted}
            size="sm"
          />
        );
        return (
          <div key={marker.id}>
            {marker.entryId && onSelect ? (
              <button
                type="button"
                aria-label={marker.label}
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{ left: `${icon.x / 2}%`, top: `${icon.y / 2}%` }}
                onClick={() => onSelect(marker.entryId!)}
              >
                {glyph}
              </button>
            ) : (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${icon.x / 2}%`, top: `${icon.y / 2}%` }}
              >
                {glyph}
              </div>
            )}
            {marker.kind === "bottle" || marker.kind === "breast" || marker.kind === "solid" ? null : (
              <p
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[10px] text-muted-foreground tabular-nums"
                style={{ left: `${label.x / 2}%`, top: `${label.y / 2}%` }}
              >
                {marker.label}
              </p>
            )}
          </div>
        );
      })}

      <div className="pointer-events-none absolute inset-[22%] flex flex-col items-center justify-center gap-1 text-center">
        <p className="text-[0.7rem] text-muted-foreground">{eyebrow}</p>
        <p
          className={cn(
            "font-heading text-5xl font-medium tracking-tight tabular-nums",
            live && liveToneClass(liveTone),
          )}
        >
          {title}
        </p>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}

function describeArc(startFraction: number, lengthFraction: number): string {
  if (lengthFraction >= 1 - 1 / 86_400) {
    return `${describeArc(startFraction, 0.5)} ${describeArc(startFraction + 0.5, 0.5)}`;
  }
  const start = polarPoint(startFraction, RING);
  const end = polarPoint(startFraction + lengthFraction, RING);
  const largeArc = lengthFraction > 0.5 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${RING} ${RING} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

function liveToneClass(tone: EventTone): string {
  if (tone === "bed") return "text-[var(--event-bed)]";
  if (tone === "wake") return "text-[var(--event-wake)]";
  if (tone === "bottle") return "text-[var(--event-bottle)]";
  if (tone === "breast") return "text-[var(--event-breast)]";
  if (tone === "solid") return "text-[var(--event-solid)]";
  return "text-[var(--event-nap)]";
}
