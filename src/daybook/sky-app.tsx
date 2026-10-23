"use client";

import { CloudCopyProvider } from "../backup/cloud-copy.tsx";
import { SkyGlyphs } from "./activity-glyph";
import { SkyShell } from "./sky-shell";
import { DaybookProvider } from "./store.tsx";

export function SkyApp() {
  return (
    <DaybookProvider>
      <CloudCopyProvider>
        <SkyGlyphs value={true}>
          <SkyShell />
        </SkyGlyphs>
      </CloudCopyProvider>
    </DaybookProvider>
  );
}
