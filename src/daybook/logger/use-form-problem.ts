import { useState } from "react";
import { t } from "@/daybook/i18n.ts";
import type { Locale } from "@/daybook/domain/types.ts";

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
    /** Passes the answer of `commit` on, saying so when the store would not take it. */
    stored(saved: boolean, locale: Locale): boolean {
      if (!saved) setText(t(locale, "notice.saveFailedRetry"));
      return saved;
    },
  };
}
