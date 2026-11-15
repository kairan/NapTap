"use client";

import { useState } from "react";
import { DayHeader } from "@/naptap/day/day-header.tsx";
import { journalTitle } from "@/naptap/day/journal-labels.ts";
import { t } from "@/naptap/i18n.ts";
import { TodayHeader } from "@/naptap/today/today-header.tsx";
import { SKY_THEMES, type Locale, type SkyTheme } from "@/naptap/domain/types.ts";
import { ageLineLong } from "@/naptap/domain/view.ts";
import { ComponentCard, State } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";
import { DESIGN_NOW } from "./fixtures.ts";
import { LiveDay, LiveToday } from "./live-screens.tsx";

const noop = () => {};

export function EmptyCard() {
  return (
    <ComponentCard id="empty">
      <State label="Hoje, nothing logged" note="Live: tap a circle to log the first entry">
        <LiveToday scenario="empty" />
      </State>
      <State label="Dia, nothing logged">
        <LiveDay scenario="empty" />
      </State>
    </ComponentCard>
  );
}

export function AvatarCard() {
  const { locale } = useDesign();
  const heading = journalTitle(DESIGN_NOW, DESIGN_NOW, locale);
  return (
    <ComponentCard id="avatar">
      <State label="Named" note="Hoje's header: name, age line, initial">
        <div className="naptap-design-fill">
          <TodayHeader
            locale={locale}
            name="Isaac"
            ageLine={ageLineLong({ name: "Isaac", birthDate: "2026-04-22" }, DESIGN_NOW, locale)}
            initial="I"
            onAvatar={noop}
          />
        </div>
      </State>
      <State label="No name, no birth date" note="A dot, and the age line asks for the date">
        <div className="naptap-design-fill">
          <TodayHeader
            locale={locale}
            name=""
            ageLine={ageLineLong({ name: "", birthDate: null }, DESIGN_NOW, locale)}
            initial={null}
            onAvatar={noop}
          />
        </div>
      </State>
      <State label="On Dia" note=".naptap-journal-avatar beside the view switch">
        <div className="naptap-journal naptap-design-fill">
          <DayHeader locale={locale} title={heading.title} isToday={heading.today} name="Isaac" initial="I" viewSwitch={null} onAvatar={noop} />
        </div>
      </State>
    </ComponentCard>
  );
}

// Mirrors the language buttons and the sky fieldset of src/naptap/account/account-screen.tsx,
// which draws them inline with the log's own setting; the classes and aria-pressed are the same,
// so account.css styles them as Conta does.
export function SkyPickerCard() {
  const { locale } = useDesign();
  const [theme, setTheme] = useState<SkyTheme>("auto");
  const [language, setLanguage] = useState<Locale>(locale);
  return (
    <ComponentCard id="sky-picker">
      <State label={theme === "auto" ? "By the hour" : "Pinned"} note="Live: pick a sky (the board's own sky stays)">
        <fieldset className="sky-theme naptap-glass naptap-design-fill">
          <legend>{t(locale, "sky.theme")}</legend>
          {SKY_THEMES.map((option) => (
            <button key={option} type="button" className="sky-theme-opt" aria-pressed={theme === option} onClick={() => setTheme(option)}>
              <span className={`sky-theme-swatch sky-theme-swatch-${option}`} aria-hidden="true" />
              <span>{t(locale, `sky.theme.${option}`)}</span>
            </button>
          ))}
          <p className="naptap-muted">{t(locale, theme === "auto" ? "sky.theme.autoHint" : "sky.theme.pinnedHint")}</p>
        </fieldset>
      </State>
      <State label="Language" note="The same option, without a swatch">
        <section className="naptap-account-group naptap-design-fill">
          <h2>{t(locale, "account.language")}</h2>
          {(["pt", "en"] as const).map((option) => (
            <button key={option} type="button" className="sky-theme-opt" aria-pressed={language === option} onClick={() => setLanguage(option)}>
              {t(locale, option === "pt" ? "locale.portuguese" : "locale.english")}
            </button>
          ))}
        </section>
      </State>
    </ComponentCard>
  );
}
