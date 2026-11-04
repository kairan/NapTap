"use client";

import { CalendarRange, NotebookText } from "lucide-react";
import { t } from "@/daybook/i18n.ts";
import type { Locale } from "@/daybook/domain/types.ts";

export type DiaView = "day" | "week";

// Dia's two views: the day journal and the days before it. One small round button in the
// screen's top row flips between them; it is named for the view it opens, and shows that view's
// icon. Each screen draws it in its own header.
export function SkyDiaSwitch({
  locale,
  view,
  onView,
}: {
  locale: Locale;
  view: DiaView;
  onView: (view: DiaView) => void;
}) {
  const target: DiaView = view === "day" ? "week" : "day";
  const Icon = target === "week" ? CalendarRange : NotebookText;
  return (
    <button
      type="button"
      className="sky-view-btn"
      data-testid="sky-view-switch"
      data-view={view}
      aria-label={t(locale, target === "week" ? "dia.view.week" : "dia.view.day")}
      onClick={() => onView(target)}
    >
      <span>
        <Icon aria-hidden="true" size={18} strokeWidth={2} />
      </span>
    </button>
  );
}
