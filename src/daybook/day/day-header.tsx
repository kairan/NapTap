import type { ReactNode } from "react";
import { t } from "@/daybook/i18n.ts";
import type { Locale } from "@/daybook/domain/types.ts";

export function DayHeader({
  locale,
  title,
  isToday,
  name,
  initial,
  viewSwitch,
  onAvatar,
}: {
  locale: Locale;
  title: string;
  isToday: boolean;
  // The baby's name, already trimmed.
  name: string;
  initial: string | null;
  // Flips Dia to Semana; drawn beside the avatar.
  viewSwitch: ReactNode;
  onAvatar: () => void;
}) {
  return (
    <header className="sky-b-head">
      <h1>
        {title}
        {isToday ? <span className="sky-b-today">{t(locale, "date.today")}</span> : null}
      </h1>
      <div className="sky-b-tools">
        {viewSwitch}
        <button
          type="button"
          className="sky-b-av"
          aria-label={name || t(locale, "nav.account")}
          onClick={onAvatar}
        >
          {initial ?? "·"}
        </button>
      </div>
    </header>
  );
}
