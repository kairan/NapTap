import { fill, t } from "@/naptap/i18n.ts";
import { overlappingSleeps } from "@/naptap/domain/log/sleep.ts";
import { timeSpan } from "@/naptap/today/labels.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import type { Locale } from "@/naptap/domain/types.ts";

/**
 * Under the times of a sleep: says when they run over another sleep. Overlap is allowed, so this
 * only tells; it never blocks Guardar. The element stays so a screen reader announces the change.
 * `span` is null while the times cannot be read as a sleep (an end before the start).
 */
export function SleepOverlapNote({
  locale,
  selfId,
  span,
  now,
}: {
  locale: Locale;
  selfId: string | null;
  span: { startedAt: string; endedAt: string | null } | null;
  now: number;
}) {
  const { store } = useLog();
  const first = span
    ? overlappingSleeps(store, selfId, span.startedAt, span.endedAt, new Date(now))[0]
    : undefined;
  return (
    <p role="status" className="naptap-muted naptap-edit-overlap">
      {first
        ? fill(t(locale, "form.sleepOverlap"), { span: timeSpan(new Date(first.startedAt), first, locale) })
        : null}
    </p>
  );
}
