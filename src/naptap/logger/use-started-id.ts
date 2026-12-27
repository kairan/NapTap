import { useState } from "react";
import type { CommitOutcome } from "@/naptap/storage/commit.ts";

/**
 * The timer this page started: the page becomes its edit page, and stopping it does not drop the
 * page. A timer that was running already, or that another tab starts, is not this page's: the form
 * stays, to log one that already happened, with what was typed in it.
 */
export function useStartedId(openId: string | undefined) {
  const [asked, setAsked] = useState(false);
  const [startedId, setStartedId] = useState<string | null>(null);
  if (asked && openId && startedId === null) setStartedId(openId);
  return {
    startedId,
    /**
     * Takes the outcome of the start. A write that failed started nothing, and neither did one that
     * found a timer already running (another tab's): that timer is not this page's.
     */
    follow(outcome: CommitOutcome) {
      if (outcome.ok && outcome.how === "saved") setAsked(true);
    },
  };
}
