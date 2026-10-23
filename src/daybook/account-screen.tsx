"use client";

import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CloudCopySection } from "../backup/cloud-copy.tsx";
import { babyInitial } from "./baby-initial.ts";
import { t } from "./i18n.ts";
import { confirmDevSampleOverwrite, daybookHasUserData } from "./dev-sample.ts";
import { sampleStateForNow } from "./sample.ts";
import { setLocale, setSkyTheme } from "./log.ts";
import { SKY_THEMES, type Locale } from "./types.ts";
import { useDaybook } from "./store.tsx";
import { ageLineLong } from "./view.ts";

export function AccountScreen({
  showSkyTheme = false,
  onOpenBaby,
}: {
  showSkyTheme?: boolean;
  // /sky only: opens the baby's name and birth date, and adds that group to the screen.
  onOpenBaby?: () => void;
}) {
  const { store, commit, now } = useDaybook();
  const locale = store.locale;

  function choose(next: Locale) {
    commit((state) => setLocale(state, next));
  }

  function loadDevSample() {
    if (daybookHasUserData(store) && !confirmDevSampleOverwrite(locale)) return;
    commit(() => sampleStateForNow());
  }

  // Production builds can opt in with NEXT_PUBLIC_SHOW_DEV_SAMPLE=1 while testing.
  const showDevSample =
    process.env.NODE_ENV === "development" ||
    process.env.NEXT_PUBLIC_SHOW_DEV_SAMPLE === "1";
  const devSample = showDevSample ? (
    <Button
      type="button"
      variant="secondary"
      className="sky-account-dev"
      onClick={loadDevSample}
    >
      {t(locale, "account.devSample")}
    </Button>
  ) : null;
  const languages = (["pt", "en"] as const).map((option) => {
    const label = t(locale, option === "pt" ? "locale.portuguese" : "locale.english");
    // The Sky app styles its picks itself; the classic app at / keeps its buttons.
    return showSkyTheme ? (
      <button
        key={option}
        type="button"
        className="sky-theme-opt"
        aria-pressed={locale === option}
        onClick={() => choose(option)}
      >
        {label}
      </button>
    ) : (
      <Button
        key={option}
        type="button"
        variant={locale === option ? "default" : "outline"}
        aria-pressed={locale === option}
        onClick={() => choose(option)}
      >
        {label}
      </Button>
    );
  });

  if (!showSkyTheme) {
    return (
      <div className="daybook flex flex-col gap-3 p-4">
        {devSample}
        {languages}
      </div>
    );
  }

  const name = store.baby.name.trim();
  const age = ageLineLong(store.baby, new Date(now), locale);

  // Baby, then language, then sky; the sample loader is a developer's tool, so it goes last.
  return (
    <div className="daybook sky-account" data-testid="sky-account">
      <h1 className="sky-serif text-2xl">{t(locale, "nav.account")}</h1>
      {onOpenBaby ? (
        <section className="sky-acc-group" aria-labelledby="sky-acc-baby">
          <h2 id="sky-acc-baby">{t(locale, "account.baby")}</h2>
          <button type="button" className="sky-acc-baby sky-glass" onClick={onOpenBaby}>
            <span className="sky-b-av" aria-hidden="true">
              {babyInitial(name) ?? "·"}
            </span>
            <span className="sky-acc-baby-text">
              {name ? <b>{name}</b> : null}
              <small className="sky-muted">{age}</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </button>
        </section>
      ) : null}
      <section className="sky-acc-group" aria-labelledby="sky-acc-language">
        <h2 id="sky-acc-language">{t(locale, "account.language")}</h2>
        {languages}
      </section>
      <fieldset className="sky-theme sky-glass" data-testid="sky-theme">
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
        <p className="sky-muted">
          {t(locale, store.skyTheme === "auto" ? "sky.theme.autoHint" : "sky.theme.pinnedHint")}
        </p>
      </fieldset>
      <CloudCopySection />
      {devSample}
    </div>
  );
}
