"use client";

import { CloudCopyProvider } from "@/backup/cloud-copy.tsx";
import { AssistantInboxProvider } from "@/inbox/assistant-inbox.tsx";
import { AppShell } from "./shell";
import { LogProvider } from "@/naptap/storage/store.tsx";

export function NapTapApp() {
  return (
    <LogProvider>
      <CloudCopyProvider>
        <AssistantInboxProvider>
          <AppShell />
        </AssistantInboxProvider>
      </CloudCopyProvider>
    </LogProvider>
  );
}
