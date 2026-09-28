"use client";

import { Button } from "@/components/ui/button";
import { t } from "./i18n.ts";
import { setLocale } from "./log.ts";
import type { Locale } from "./types.ts";
import { useDaybook } from "./store.tsx";

export function AccountScreen() {
  const { store, commit } = useDaybook();
  const locale = store.locale;

  function choose(next: Locale) {
    commit((state) => setLocale(state, next));
  }

  return (
    <div className="daybook flex flex-col gap-3 p-4">
      <Button
        type="button"
        variant={locale === "pt" ? "default" : "outline"}
        onClick={() => choose("pt")}
      >
        {t(locale, "locale.portuguese")}
      </Button>
      <Button
        type="button"
        variant={locale === "en" ? "default" : "outline"}
        onClick={() => choose("en")}
      >
        {t(locale, "locale.english")}
      </Button>
    </div>
  );
}
