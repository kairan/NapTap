"use client";

import { SkyGlyphs } from "./activity-glyph";
import { SkyShell } from "./sky-shell";
import { DaybookProvider } from "./store.tsx";

export function SkyApp() {
  return (
    <DaybookProvider>
      <SkyGlyphs value={true}>
        <SkyShell />
      </SkyGlyphs>
    </DaybookProvider>
  );
}
