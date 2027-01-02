"use client";

import type { ReactNode, RefObject } from "react";
import type { Locale } from "@/naptap/domain/types.ts";
import { t } from "@/naptap/i18n.ts";
import { PickerSheet } from "@/naptap/ui/picker-sheet.tsx";
import { Drum } from "./drum.tsx";

/**
 * The wheels of a form's time or length, on a sheet over the form. Under the row they took half of
 * what scrolls, and a thumb there cannot say whether it means the page or the hour; with the page
 * held still, every drag is the wheel's. A turn changes the form at once, so every way out keeps it:
 * Guardar on the form is what stores it.
 */
export function WheelSheet({
  id,
  title,
  locale,
  returnFocus,
  onClose,
  children,
}: {
  id: string;
  title: string;
  locale: Locale;
  returnFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <PickerSheet name={id} title={title} done={t(locale, "pick.done")} returnFocus={returnFocus} onClose={onClose}>
      <Drum id={`${id}-drum`}>{children}</Drum>
    </PickerSheet>
  );
}
