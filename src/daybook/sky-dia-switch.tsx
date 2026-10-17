"use client";

import { t, type MessageKey } from "./i18n.ts";
import type { Locale } from "./types.ts";

export type DiaView = "day" | "week";

const VIEWS: { view: DiaView; label: MessageKey }[] = [
  { view: "day", label: "dia.view.day" },
  { view: "week", label: "dia.view.week" },
];

// Dia's two views: the day journal and the days before it. The shell
// docks it above the tab bar, where a thumb reaches it, and it stays put when the view changes.
export function SkyDiaSwitch({
  locale,
  view,
  onView,
}: {
  locale: Locale;
  view: DiaView;
  onView: (view: DiaView) => void;
}) {
  return (
    <div className="sky-seg" role="group" aria-label={t(locale, "dia.view")}>
      {VIEWS.map((item) => (
        <button
          key={item.view}
          type="button"
          aria-pressed={view === item.view}
          onClick={() => onView(item.view)}
        >
          {t(locale, item.label)}
        </button>
      ))}
    </div>
  );
}
