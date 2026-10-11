"use client";

import { SkyShell } from "./sky-shell";
import { DaybookProvider } from "./store.tsx";

export function SkyApp() {
  return (
    <DaybookProvider>
      <SkyShell />
    </DaybookProvider>
  );
}
