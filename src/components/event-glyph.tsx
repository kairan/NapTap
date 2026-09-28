import type { LucideIcon } from "lucide-react";
import {
  Baby,
  CloudMoon,
  Milk,
  MoonStar,
  Soup,
  Sunrise,
  Sunset,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ClockMarkerKind } from "@/lib/clock";
import type { Entry } from "@/lib/types";

export type EventTone = "wake" | "nap" | "bed" | "bottle" | "breast" | "solid";

const TONE_ICON: Record<EventTone, LucideIcon> = {
  wake: Sunrise,
  nap: CloudMoon,
  bed: Sunset,
  bottle: Milk,
  breast: Baby,
  solid: Soup,
};

const TONE_CLASS: Record<EventTone, string> = {
  wake: "bg-[color-mix(in_oklch,var(--event-wake)_26%,transparent)] text-[var(--event-wake)]",
  nap: "bg-[color-mix(in_oklch,var(--event-nap)_26%,transparent)] text-[var(--event-nap)]",
  bed: "bg-[color-mix(in_oklch,var(--event-bed)_26%,transparent)] text-[var(--event-bed)]",
  bottle: "bg-[color-mix(in_oklch,var(--event-bottle)_26%,transparent)] text-[var(--event-bottle)]",
  breast: "bg-[color-mix(in_oklch,var(--event-breast)_26%,transparent)] text-[var(--event-breast)]",
  solid: "bg-[color-mix(in_oklch,var(--event-solid)_26%,transparent)] text-[var(--event-solid)]",
};

export function toneForMarker(kind: ClockMarkerKind): EventTone {
  if (kind === "wake" || kind === "now") return "wake";
  if (kind === "nap" || kind === "next-nap") return "nap";
  if (kind === "bed" || kind === "bed-plan") return "bed";
  if (kind === "bottle") return "bottle";
  if (kind === "breast") return "breast";
  return "solid";
}

export function toneForEntry(entry: Entry): EventTone {
  if (entry.kind === "sleep") return entry.sleepKind === "night" ? "bed" : "nap";
  return entry.kind;
}

export function iconForTone(tone: EventTone): LucideIcon {
  if (tone === "wake") return Sunrise;
  if (tone === "nap") return CloudMoon;
  if (tone === "bed") return Sunset;
  if (tone === "bottle") return Milk;
  if (tone === "breast") return Baby;
  return Soup;
}

export function EventGlyph({
  tone,
  icon,
  predicted = false,
  size = "md",
}: {
  tone: EventTone;
  icon?: LucideIcon;
  predicted?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const Icon = icon ?? TONE_ICON[tone];
  return (
    <span
      className={cn(
        "flex items-center justify-center rounded-full",
        TONE_CLASS[tone],
        predicted && "border border-dashed border-current/50 bg-transparent",
        size === "sm" && "size-8",
        size === "md" && "size-10",
        size === "lg" && "size-14",
      )}
    >
      <Icon className={cn(size === "sm" && "size-3.5", size === "md" && "size-5", size === "lg" && "size-6")} />
    </span>
  );
}

export function iconForEntry(entry: Entry): LucideIcon {
  if (entry.kind === "sleep" && !entry.endedAt) return MoonStar;
  return iconForTone(toneForEntry(entry));
}
