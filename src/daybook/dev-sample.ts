import { sampleStateForNow } from "./sample.ts";
import type { DaybookState } from "./types.ts";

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
