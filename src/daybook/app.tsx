"use client";

import { CloudCopyProvider } from "@/backup/cloud-copy.tsx";
import { AssistantInboxProvider } from "@/inbox/assistant-inbox.tsx";
import { AppShell } from "./shell";
import { DaybookProvider } from "@/daybook/storage/store.tsx";

export function DaybookApp() {
  return (
    <DaybookProvider>
      <CloudCopyProvider>
        <AssistantInboxProvider>
          <AppShell />
        </AssistantInboxProvider>
      </CloudCopyProvider>
    </DaybookProvider>
  );
}
