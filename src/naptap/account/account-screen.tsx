"use client";

import { ChevronRight } from "lucide-react";
import { changed } from "@/naptap/domain/change.ts";
import { Button } from "@/naptap/account/button";
import { CloudCopySection } from "@/backup/cloud-copy.tsx";
import { babyInitial } from "@/naptap/domain/baby-initial.ts";
import { t } from "@/naptap/i18n.ts";
import { confirmDevSampleOverwrite, logHasUserData } from "@/naptap/domain/dev-sample.ts";
import { sampleStateForNow } from "@/naptap/domain/sample.ts";
import { setLocale, setSkyTheme } from "@/naptap/domain/log/settings.ts";
import { SKY_THEMES, type Locale } from "@/naptap/domain/types.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { ageLineLong } from "@/naptap/domain/view.ts";

export function AccountScreen({ onOpenBaby }: { onOpenBaby: () => void }) {
  const { store, commit, now } = useLog();
  const locale = store.locale;

  function choose(next: Locale) {
    commit((state) => setLocale(state, next));
  }

  function loadDevSample() {
    if (logHasUserData(store) && !confirmDevSampleOverwrite(locale)) return;
    // The sample replaces the log on purpose, whatever is stored.
    commit((_state, at) => changed(sampleStateForNow(at)));
  }

  // Production builds can opt in with NEXT_PUBLIC_SHOW_DEV_SAMPLE=1 while testing.
  const showDevSample =
    process.env.NODE_ENV === "development" ||
    process.env.NEXT_PUBLIC_SHOW_DEV_SAMPLE === "1";
  const devSample = showDevSample ? (
    <Button
      type="button"
      variant="secondary"
      className="naptap-account-dev"
      onClick={loadDevSample}
    >
      {t(locale, "account.devSample")}
    </Button>
  ) : null;
  const languages = (["pt", "en"] as const).map((option) => {
    const label = t(locale, option === "pt" ? "locale.portuguese" : "locale.english");
    return (
      <button
        key={option}
        type="button"
        className="sky-theme-opt"
        aria-pressed={locale === option}
        onClick={() => choose(option)}
      >
        {label}
      </button>
    );
  });

  const name = store.baby.name.trim();
  const age = ageLineLong(store.baby, new Date(now), locale);

  // Baby, then language, then sky; the sample loader is a developer's tool, so it goes last.
  return (
    <div className="naptap naptap-account" data-testid="naptap-account">
      <h1 className="naptap-serif">{t(locale, "nav.account")}</h1>
      <section className="naptap-account-group" aria-labelledby="naptap-account-baby">
        <h2 id="naptap-account-baby">{t(locale, "account.baby")}</h2>
        <button type="button" className="naptap-account-baby naptap-glass" onClick={onOpenBaby}>
          <span className="naptap-journal-avatar" aria-hidden="true">
            {babyInitial(name) ?? "·"}
          </span>
          <span className="naptap-account-baby-text">
            {name ? <b>{name}</b> : null}
            <small className="naptap-muted">{age}</small>
          </span>
          <ChevronRight aria-hidden="true" />
        </button>
      </section>
      <section className="naptap-account-group" aria-labelledby="sky-acc-language">
        <h2 id="sky-acc-language">{t(locale, "account.language")}</h2>
        {languages}
      </section>
      <fieldset className="sky-theme naptap-glass" data-testid="sky-theme">
        <legend>{t(locale, "sky.theme")}</legend>
        {SKY_THEMES.map((theme) => (
          <button
            key={theme}
            type="button"
            className="sky-theme-opt"
            aria-pressed={store.skyTheme === theme}
            onClick={() => commit((state) => setSkyTheme(state, theme))}
          >
            <span className={`sky-theme-swatch sky-theme-swatch-${theme}`} aria-hidden="true" />
            <span>{t(locale, `sky.theme.${theme}`)}</span>
          </button>
        ))}
        <p className="naptap-muted">
          {t(locale, store.skyTheme === "auto" ? "sky.theme.autoHint" : "sky.theme.pinnedHint")}
        </p>
      </fieldset>
      <CloudCopySection />
      {devSample}
    </div>
  );
}
