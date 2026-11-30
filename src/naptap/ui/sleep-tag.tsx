import { t } from "@/naptap/i18n.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import type { SleepLook } from "./activity-glyph.tsx";

/**
 * The small pill beside a sleep's name: Dia for a nap, Noite for the night, Ativo while it runs.
 * A running sleep says Ativo alone; its glyph still tells the nap from the night.
 */
export function SleepTag({ look, locale }: { look: SleepLook; locale: Locale }) {
  const tag = look.running ? "active" : look.kind;
  return (
    <span className="naptap-sleep-tag" data-tag={tag}>
      {look.running ? <i className="naptap-sleep-tag-dot" aria-hidden="true" /> : null}
      {t(locale, `sleep.tag.${tag}`)}
    </span>
  );
}
