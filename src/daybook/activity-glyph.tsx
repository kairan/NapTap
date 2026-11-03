import type { LucideIcon } from "lucide-react";
import {
  Baby,
  Bath,
  BookOpen,
  Car,
  Droplets,
  Footprints,
  Heart,
  Milk,
  Moon,
  Pill,
  Puzzle,
  Ruler,
  Scale,
  Scissors,
  Shirt,
  Sparkles,
  Star,
  Stethoscope,
  Sun,
  Syringe,
  Thermometer,
  ToyBrick,
  Utensils,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActivityKind, EventIcon } from "./types.ts";

const GLYPH_ICON: Record<ActivityKind, LucideIcon> = {
  sleep: Moon,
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
  weight: Scale,
  height: Ruler,
  vaccine: Syringe,
  doctor: Stethoscope,
  walk: Footprints,
  sun: Sun,
  play: Puzzle,
  book: BookOpen,
  nails: Scissors,
  car: Car,
  clothes: Shirt,
  toy: ToyBrick,
};

type ActivityGlyphProps = {
  size: "circle" | "row";
} & (
  | { kind: ActivityKind }
  | { kind: "custom"; icon: EventIcon }
);

export function ActivityGlyph(props: ActivityGlyphProps) {
  const Icon = props.kind === "custom" ? EVENT_ICON[props.icon] : GLYPH_ICON[props.kind];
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
