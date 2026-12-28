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
  MoonStar,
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
import type { ActivityKind, EventIcon, SleepKind } from "@/naptap/domain/types.ts";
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

/** A sleep entry's look: a nap or the night, and whether it runs now. */
export type SleepLook = { kind: SleepKind; running: boolean };

type ActivityGlyphProps = {
  size: "tile" | "row";
} & (
  | { kind: Exclude<ActivityKind, "sleep"> }
  // A sleep entry passes its look: a nap is a lavender moon, the night a blue moon with a star,
  // a running one a brighter lavender with a dot. Without one (Sono on Hoje) it is the activity.
  | { kind: "sleep"; sleep?: SleepLook }
  | { kind: "custom"; icon: EventIcon }
);

function sleepLookClass(look: SleepLook | undefined): string | null {
  if (!look) return null;
  return cn(look.kind === "night" ? "is-night" : "is-nap", look.running && "is-active");
}

export function ActivityGlyph(props: ActivityGlyphProps) {
  const look = props.kind === "sleep" ? props.sleep : undefined;
  const Icon =
    props.kind === "custom" ? EVENT_ICON[props.icon] : look?.kind === "night" ? MoonStar : GLYPH_ICON[props.kind];
  const tone = props.kind === "custom" ? `naptap-glyph-icon-${props.icon}` : `naptap-glyph-${props.kind}`;
  return (
    <span
      className={cn(
        "naptap-glyph",
        tone,
        sleepLookClass(look),
        props.size === "tile" ? "naptap-glyph-tile" : "naptap-glyph-row",
      )}
    >
      <Icon aria-hidden="true" />
    </span>
  );
}

/** The hour the baby woke, on Plano de hoje and on Dia: a sun, on a tile like the sleeps after it. */
export function WakeGlyph() {
  return (
    <span className="naptap-glyph naptap-glyph-wake naptap-glyph-row">
      <Sun aria-hidden="true" />
    </span>
  );
}
