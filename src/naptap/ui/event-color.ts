import { fill, t, type MessageKey } from "@/naptap/i18n.ts";
import type { EventColor, EventType, Locale } from "@/naptap/domain/types.ts";

type Shade = "light" | "deep";
type Named = Exclude<EventColor, "white" | `${string}-${Shade}`>;

/** The name a swatch is read out by: the hue, with "claro" or "forte" for its other shades. */
export function colorLabel(locale: Locale, color: EventColor): string {
  if (color === "white") return t(locale, "eventType.color.white");
  const match = /^(.+)-(light|deep)$/.exec(color);
  const named = (match ? match[1] : color) as Named;
  const name = t(locale, `eventType.color.${named}` satisfies MessageKey);
  if (!match) return name;
  const shade = match[2] as Shade;
  // "Turquesa claro", "Deep turquoise": the hue goes lower case inside, the label starts upper.
  const label = fill(t(locale, `eventType.color.${shade}` satisfies MessageKey), {
    color: name.toLocaleLowerCase(locale),
  });
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}

/**
 * The class that gives an element an event type's colour in --cc, with a leading space so it
 * appends to a class list. White (or no type) adds nothing: `var(--cc, …)` falls back to it.
 */
export function colorClass(
  type: Pick<EventType, "color"> | { color?: EventColor } | null | undefined,
): string {
  const color = type?.color;
  return color && color !== "white" ? ` naptap-color-${color}` : "";
}
