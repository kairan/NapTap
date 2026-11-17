import { changed, unchanged, type Change } from "../change.ts";
import type { Locale, LogState, SkyTheme } from "../types.ts";

export function setLocale(state: LogState, locale: Locale): Change {
  return state.locale === locale ? unchanged : changed({ ...state, locale });
}

export function setSkyTheme(state: LogState, skyTheme: SkyTheme): Change {
  return state.skyTheme === skyTheme ? unchanged : changed({ ...state, skyTheme });
}
