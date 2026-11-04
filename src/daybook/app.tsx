"use client";

import { CloudCopyProvider } from "@/backup/cloud-copy.tsx";
import { AssistantInboxProvider } from "@/inbox/assistant-inbox.tsx";
import { SkyShell } from "./shell";
import { DaybookProvider } from "@/daybook/storage/store.tsx";

export function SkyApp() {
  return (
    <DaybookProvider>
      <CloudCopyProvider>
        <AssistantInboxProvider>
          <SkyShell />
        </AssistantInboxProvider>
      </CloudCopyProvider>
    </DaybookProvider>
  );
}
