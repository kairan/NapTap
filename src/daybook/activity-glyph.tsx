import type { LucideIcon } from "lucide-react";
import { Bed, Droplets, Heart, Pill, Thermometer } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActivityKind } from "./types.ts";
import "./daybook.css";

const GLYPH_ICON: Record<ActivityKind, LucideIcon> = {
  sleep: Bed,
  breast: Heart,
  medicine: Pill,
  diaper: Droplets,
  health: Thermometer,
};

export function ActivityGlyph({
  kind,
  size,
}: {
  kind: ActivityKind;
  size: "circle" | "row";
}) {
  const Icon = GLYPH_ICON[kind];
  return (
    <span
      className={cn(
        "daybook-glyph",
        `daybook-glyph-${kind}`,
        size === "circle" ? "daybook-glyph-circle" : "daybook-glyph-row",
      )}
    >
      <Icon aria-hidden="true" />
    </span>
  );
}
