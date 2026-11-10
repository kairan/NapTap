import { t } from "@/naptap/i18n.ts";
import type { Locale } from "@/naptap/domain/types.ts";

export function TodayHeader({
  locale,
  name,
  ageLine,
  initial,
  onAvatar,
}: {
  locale: Locale;
  // The baby's name, already trimmed.
  name: string;
  ageLine: string;
  initial: string | null;
  onAvatar: () => void;
}) {
  return (
    <header className="naptap-top">
      <div>
        <h1>{name || " "}</h1>
        {/* The prompt is the age line whenever the date is missing, including during a sleep or a
            feed. The wake-window hint yields in those states, so it cannot decide this. */}
        {ageLine === t(locale, "age.setBirthDate") ? (
          <button type="button" className="naptap-top-link" onClick={onAvatar}>
            {ageLine}
          </button>
        ) : (
          <small>{ageLine}</small>
        )}
      </div>
      <button
        type="button"
        className="naptap-avatar"
        aria-label={name || t(locale, "nav.account")}
        onClick={onAvatar}
      >
        {initial ?? "·"}
      </button>
    </header>
  );
}
