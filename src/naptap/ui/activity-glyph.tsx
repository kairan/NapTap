import type { ComponentType, SVGProps } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Apple,
  Baby,
  Bandage,
  Bath,
  BookOpen,
  Cake,
  Camera,
  Car,
  Carrot,
  Footprints,
  Frown,
  GlassWater,
  Heart,
  Hospital,
  House,
  Milk,
  Moon,
  Music,
  Palette,
  Pill,
  Plane,
  Puzzle,
  Ruler,
  Scale,
  Scissors,
  Shirt,
  Smile,
  Sparkles,
  Star,
  Stethoscope,
  Sun,
  Syringe,
  Thermometer,
  Toothbrush,
  ToyBrick,
  TreePine,
  Trophy,
  Users,
  Utensils,
  Waves,
} from "lucide-react";
import { cn } from "cn";
import type { ActivityKind, EventIcon } from "@/naptap/domain/types.ts";
import { DiaperIcon } from "./diaper-icons.tsx";

const GLYPH_ICON: Record<ActivityKind, ComponentType<SVGProps<SVGSVGElement>>> = {
  sleep: Moon,
  breast: Heart,
  medicine: Pill,
  diaper: DiaperIcon,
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
  apple: Apple,
  carrot: Carrot,
  water: GlassWater,
  cake: Cake,
  music: Music,
  camera: Camera,
  park: TreePine,
  swim: Waves,
  trophy: Trophy,
  art: Palette,
  smile: Smile,
  cry: Frown,
  bandage: Bandage,
  hospital: Hospital,
  house: House,
  visit: Users,
  plane: Plane,
  toothbrush: Toothbrush,
};

type ActivityGlyphProps = {
  size: "circle" | "row";
} & (
  | { kind: ActivityKind }
  | { kind: "custom"; icon: EventIcon }
);

export function ActivityGlyph(props: ActivityGlyphProps) {
  const Icon = props.kind === "custom" ? EVENT_ICON[props.icon] : GLYPH_ICON[props.kind];
  const tone = props.kind === "custom" ? `naptap-glyph-icon-${props.icon}` : `naptap-glyph-${props.kind}`;
  return (
    <span
      className={cn(
        "naptap-glyph",
        tone,
        props.size === "circle" ? "naptap-glyph-circle" : "naptap-glyph-row",
      )}
    >
      <Icon aria-hidden="true" />
    </span>
  );
}
