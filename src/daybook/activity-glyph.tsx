import type { LucideIcon } from "lucide-react";
import {
  Baby,
  Bath,
  Bed,
  Droplets,
  Heart,
  Milk,
  Moon,
  Pill,
  Sparkles,
  Star,
  Thermometer,
  Utensils,
} from "lucide-react";
import { createContext, useContext } from "react";
import { cn } from "@/lib/utils";
import type { ActivityKind, EventIcon } from "./types.ts";

const GLYPH_ICON: Record<ActivityKind, LucideIcon> = {
  sleep: Bed,
  breast: Heart,
  medicine: Pill,
  diaper: Droplets,
  health: Thermometer,
};

export const EVENT_ICON: Record<EventIcon, LucideIcon> = {
  bottle: Milk,
  bath: Bath,
  baby: Baby,
  solids: Utensils,
  star: Star,
  spark: Sparkles,
};

export const EVENT_ICON_COLOR: Record<EventIcon, string> = {
  bottle: "#7eb6e0",
  bath: "#5ec4d4",
  baby: "#e3a15a",
  solids: "#e08a4f",
  star: "#e2c15a",
  spark: "#b794f6",
};

// /sky draws sleep as a moon; the Daybook at / keeps the bed.
const SkyGlyphContext = createContext(false);
export const SkyGlyphs = SkyGlyphContext.Provider;

type ActivityGlyphProps = {
  size: "circle" | "row";
} & (
  | { kind: ActivityKind }
  | { kind: "custom"; icon: EventIcon }
);

export function ActivityGlyph(props: ActivityGlyphProps) {
  const sky = useContext(SkyGlyphContext);
  const Icon =
    props.kind === "custom"
      ? EVENT_ICON[props.icon]
      : sky && props.kind === "sleep"
        ? Moon
        : GLYPH_ICON[props.kind];
  const tone = props.kind === "custom" ? `daybook-glyph-icon-${props.icon}` : `daybook-glyph-${props.kind}`;
  return (
    <span
      className={cn(
        "daybook-glyph",
        tone,
        props.size === "circle" ? "daybook-glyph-circle" : "daybook-glyph-row",
      )}
    >
      <Icon aria-hidden="true" />
    </span>
  );
}
