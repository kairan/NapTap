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
      {(["pt", "en"] as const).map((option) => {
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
      })}
      {showSkyTheme ? (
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
          <p className="sky-muted">{t(locale, "sky.theme.autoHint")}</p>
        </fieldset>
      ) : null}
    </div>
  );
}
