import type { SVGProps } from "react";
import type { DiaperCondition } from "@/naptap/domain/types.ts";

type IconProps = SVGProps<SVGSVGElement>;

/** Fralda's own glyph. Lucide has no diaper, so it is drawn on Lucide's grid and stroke. */
export function DiaperIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5V11c0 5-4 9-9 9s-9-4-9-9Z" />
      <path d="M3 9h18" />
      <path d="M3.5 9.5c3.5 0 6.5 3.5 6.5 9.8" />
      <path d="M20.5 9.5c-3.5 0-6.5 3.5-6.5 9.8" />
    </svg>
  );
}

/** Wet: filled, so it still reads at the size of a line of text. */
export function PeeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" {...props}>
      <path d="M7 3.5C5.6 6 4 8.2 4 10.2a3 3 0 0 0 6 0C10 8.2 8.4 6 7 3.5Z" />
      <path d="M16.5 8c-1.8 3-3.8 5.6-3.8 8a3.8 3.8 0 0 0 7.6 0c0-2.4-2-5-3.8-8Z" />
      <path d="M7.5 15.5c-.9 1.5-2 2.8-2 4a2 2 0 0 0 4 0c0-1.2-1.1-2.5-2-4Z" />
    </svg>
  );
}

/** Dirty. */
export function PoopIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" {...props}>
      <path d="M12.6 2.5c.3 1.6-.4 2.6-1.8 3.2C8.6 6.6 7.6 8 8.2 9.6 6.2 10 5 11.4 5.3 13.3 3.4 13.8 2.3 15.3 2.6 17.2 3 19.5 5 21 7.4 21h9.2c2.4 0 4.4-1.5 4.8-3.8.3-1.9-.8-3.4-2.7-3.9.3-1.9-.9-3.3-2.9-3.7.4-2.6-1-4.4-3.2-7.3Z" />
    </svg>
  );
}

/**
 * What a diaper held, as pictures: the drops, the pile, or both. Decoration beside the word,
 * which stays the label, so a screen reader hears it once.
 */
export function DiaperConditionIcons({ condition }: { condition: DiaperCondition }) {
  return (
    <span className="naptap-diaper-icons" aria-hidden="true">
      {condition !== "dirty" ? <PeeIcon /> : null}
      {condition !== "wet" ? <PoopIcon /> : null}
    </span>
  );
}
