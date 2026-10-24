"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useCloudCopyState } from "../backup/cloud-copy.tsx";
import { assistantInboxEnabled } from "./flag.ts";
import { useAssistantInbox, type AssistantInbox } from "./use-assistant-inbox.ts";

const AssistantInboxContext = createContext<AssistantInbox | null>(null);

/**
 * Runs the assistant inbox for the whole app, inside CloudCopyProvider. With the flag off
 * it renders its children and nothing else: no pull, no state.
 */
export function AssistantInboxProvider({ children }: { children: ReactNode }) {
  const cloud = useCloudCopyState();
  if (!assistantInboxEnabled() || !cloud) return <>{children}</>;
  return <Running cloud={cloud}>{children}</Running>;
}

function Running({ cloud, children }: { cloud: NonNullable<ReturnType<typeof useCloudCopyState>>; children: ReactNode }) {
  const inbox = useAssistantInbox(cloud);
  return <AssistantInboxContext.Provider value={inbox}>{children}</AssistantInboxContext.Provider>;
}

/** The inbox state, or null when the feature is off. */
export function useAssistantInboxState(): AssistantInbox | null {
  return useContext(AssistantInboxContext);
}
