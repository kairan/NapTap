import { useState } from "react";
import { t, type MessageKey } from "@/naptap/i18n.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import type { CommitOutcome } from "@/naptap/storage/commit.ts";

/** The message under a form that refused to save. Any edit takes it away. */
export function useFormProblem() {
  // `refused` is the log's reason, so a form can show it beside the row it is about.
  const [shown, setShown] = useState<{ text: string; refused: MessageKey | null } | null>(null);
  return {
    text: shown?.text ?? null,
    refused: shown?.refused ?? null,
    clear: () => setShown(null),
    /** Shows why the form did not save, and answers false for `save` to return. */
    refuse(message: string, refused: MessageKey | null = null): false {
      setShown({ text: message, refused });
      return false;
    },
    edit<T>(set: (value: T) => void, value: T) {
      set(value);
      setShown(null);
    },
    /**
     * True when the form may close: the log took the change, or already held it. A refusal says
     * its own reason; only a failed write asks for a retry.
     */
    stored(outcome: CommitOutcome, locale: Locale): boolean {
      if (outcome.ok) return true;
      setShown(
        outcome.how === "refused"
          ? { text: t(locale, outcome.problem), refused: outcome.problem }
          : { text: t(locale, "notice.saveFailedRetry"), refused: null },
      );
      return false;
    },
  };
}
