"use client";

import { CloudCopyProvider } from "../backup/cloud-copy.tsx";
import { AssistantInboxProvider } from "../inbox/assistant-inbox.tsx";
import { SkyGlyphs } from "./activity-glyph";
import { SkyShell } from "./sky-shell";
import { DaybookProvider } from "./store.tsx";

export function SkyApp() {
  return (
    <DaybookProvider>
      <CloudCopyProvider>
        <AssistantInboxProvider>
          <SkyGlyphs value={true}>
            <SkyShell />
          </SkyGlyphs>
        </AssistantInboxProvider>
      </CloudCopyProvider>
    </DaybookProvider>
  );
}
