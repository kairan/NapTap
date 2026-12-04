"use client";

import { CloudCopyProvider } from "@/backup/cloud-copy.tsx";
import { AssistantInboxProvider } from "@/inbox/assistant-inbox.tsx";
import { RemindersProvider } from "@/reminders/reminders-context.tsx";
import { AppShell } from "./shell";
import { LogProvider } from "@/naptap/storage/store.tsx";

export function NapTapApp() {
  return (
    <LogProvider>
      <CloudCopyProvider>
        <AssistantInboxProvider>
          <RemindersProvider>
            <AppShell />
          </RemindersProvider>
        </AssistantInboxProvider>
      </CloudCopyProvider>
    </LogProvider>
  );
}
