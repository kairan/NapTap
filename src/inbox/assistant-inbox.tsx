"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useCloudCopyState } from "../backup/cloud-copy-context.ts";
import { t } from "../daybook/i18n.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { toastText } from "./describe.ts";
import { assistantInboxEnabled } from "./flag.ts";
import { labelOf } from "./record.ts";
import { TOAST_MS, useAssistantInbox, type AssistantInbox } from "./use-assistant-inbox.ts";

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

function Running({
  cloud,
  children,
}: {
  cloud: NonNullable<ReturnType<typeof useCloudCopyState>>;
  children: ReactNode;
}) {
  const inbox = useAssistantInbox(cloud);
  return (
    <AssistantInboxContext.Provider value={inbox}>
      {children}
      <AssistantToast inbox={inbox} />
    </AssistantInboxContext.Provider>
  );
}

/** The inbox state, or null when the feature is off. */
export function useAssistantInboxState(): AssistantInbox | null {
  return useContext(AssistantInboxContext);
}

// The deliberate exception to the one-tap rule (ADR 0002, section 4): this row did not come
// from a tap on this phone, so it is announced, and Desfazer is there for a few seconds.
function AssistantToast({ inbox }: { inbox: AssistantInbox }) {
  const { store } = useDaybook();
  const locale = store.locale;
  const { landing, dismissLanding } = inbox;

  useEffect(() => {
    if (!landing) return;
    const timer = window.setTimeout(dismissLanding, TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [landing, dismissLanding]);

  if (!landing) return null;
  const typeName = (typeId: string) => store.eventTypes.find((type) => type.id === typeId)?.name;
  const { message, canUndo } = toastText(landing, locale, (entry) => labelOf(entry, typeName));
  return (
    <div className="sky-assistant-toast" role="status" data-testid="assistant-toast">
      <span>{message}</span>
      {canUndo ? (
        <button type="button" onClick={() => void inbox.undo()}>
          {t(locale, "assistant.undo")}
        </button>
      ) : null}
    </div>
  );
}
