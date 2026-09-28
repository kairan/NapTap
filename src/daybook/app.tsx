"use client";

import { DaybookShell } from "./shell";
import { DaybookProvider } from "./store.tsx";

export function DaybookApp() {
  return (
    <DaybookProvider>
      <DaybookShell />
    </DaybookProvider>
  );
}
