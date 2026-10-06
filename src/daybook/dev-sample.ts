import { sampleStateForNow } from "./sample.ts";
import type { DaybookState, Locale } from "./types.ts";

export function daybookHasUserData(state: DaybookState): boolean {
  return (
    state.entries.length > 0 ||
    state.baby.name.trim() !== "" ||
    state.baby.birthDate !== null
  );
}

export function confirmDevSampleOverwrite(locale: Locale): boolean {
  const message =
    locale === "pt"
      ? "Isto substitui todos os dados locais do diário. Continuar?"
      : "This replaces all local daybook data. Continue?";
  return window.confirm(message);
}

export function devSampleFromUrl(): DaybookState | null {
  if (process.env.NODE_ENV !== "development") return null;
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (!params.has("sample")) return null;
  return sampleStateForNow();
}

export function stripDevSampleParam(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has("sample")) return;
  url.searchParams.delete("sample");
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(null, "", next);
}
