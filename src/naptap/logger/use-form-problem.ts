import { useState } from "react";
import { t } from "@/naptap/i18n.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import type { CommitOutcome } from "@/naptap/storage/commit.ts";

/** The message under a form that refused to save. Any edit takes it away. */
export function useFormProblem() {
  const [text, setText] = useState<string | null>(null);
  return {
    text,
    clear: () => setText(null),
    /** Shows why the form did not save, and answers false for `save` to return. */
    refuse(message: string): false {
      setText(message);
      return false;
    },
    edit<T>(set: (value: T) => void, value: T) {
      set(value);
      setText(null);
    },
    /**
     * True when the form may close: the log took the change, or already held it. A refusal says
     * its own reason; only a failed write asks for a retry.
     */
    stored(outcome: CommitOutcome, locale: Locale): boolean {
      if (outcome.ok) return true;
      setText(t(locale, outcome.how === "refused" ? outcome.problem : "notice.saveFailedRetry"));
      return false;
    },
  };
}
