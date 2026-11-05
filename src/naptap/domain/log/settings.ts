import type { Locale, LogState, SkyTheme } from "../types.ts";

export function setLocale(state: LogState, locale: Locale): LogState {
  return { ...state, locale };
}

export function setSkyTheme(state: LogState, skyTheme: SkyTheme): LogState {
  if (state.skyTheme === skyTheme) return state;
  return { ...state, skyTheme };
}
