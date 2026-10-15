"use client";

import { Button } from "@/components/ui/button";
import { t } from "./i18n.ts";
import { confirmDevSampleOverwrite, daybookHasUserData } from "./dev-sample.ts";
import { sampleStateForNow } from "./sample.ts";
import { setLocale, setSkyTheme } from "./log.ts";
import { SKY_THEMES, type Locale } from "./types.ts";
import { useDaybook } from "./store.tsx";

export function AccountScreen({ showSkyTheme = false }: { showSkyTheme?: boolean }) {
  const { store, commit } = useDaybook();
  const locale = store.locale;

  function choose(next: Locale) {
    commit((state) => setLocale(state, next));
  }

  function loadDevSample() {
    if (daybookHasUserData(store) && !confirmDevSampleOverwrite(locale)) return;
    commit(() => sampleStateForNow());
  }

  const showDevSample = process.env.NODE_ENV === "development";

  if (showSkyTheme) {
    return (
      <div className="sky-account">
        <h1 className="sky-serif">{t(locale, "nav.account")}</h1>
        {showDevSample ? (
          <button type="button" className="sky-btn" onClick={loadDevSample}>
            {t(locale, "account.devSample")}
          </button>
        ) : null}
        <fieldset className="sky-theme sky-glass sky-lang">
          <legend>{t(locale, "account.language")}</legend>
          <button
            type="button"
            className="sky-theme-opt"
            aria-pressed={locale === "pt"}
            onClick={() => choose("pt")}
          >
            {t(locale, "locale.portuguese")}
          </button>
          <button
            type="button"
            className="sky-theme-opt"
            aria-pressed={locale === "en"}
            onClick={() => choose("en")}
          >
            {t(locale, "locale.english")}
          </button>
        </fieldset>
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
          <p>{t(locale, "sky.theme.autoHint")}</p>
        </fieldset>
      </div>
    );
  }

  return (
    <div className="daybook flex flex-col gap-3 p-4">
      {showDevSample ? (
        <Button
          type="button"
          variant="secondary"
          className="sky-account-dev"
          onClick={loadDevSample}
        >
          {t(locale, "account.devSample")}
        </Button>
      ) : null}
      <Button
        type="button"
        variant={locale === "pt" ? "default" : "outline"}
        aria-pressed={locale === "pt"}
        onClick={() => choose("pt")}
      >
        {t(locale, "locale.portuguese")}
      </Button>
      <Button
        type="button"
        variant={locale === "en" ? "default" : "outline"}
        aria-pressed={locale === "en"}
        onClick={() => choose("en")}
      >
        {t(locale, "locale.english")}
      </Button>
    </div>
  );
}
