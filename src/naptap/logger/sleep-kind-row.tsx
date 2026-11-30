"use client";

import { fill, t } from "@/naptap/i18n.ts";
import type { Locale, SleepKind } from "@/naptap/domain/types.ts";
import { Row } from "./rows.tsx";

const KINDS: SleepKind[] = ["nap", "night"];

const kindLabel = (locale: Locale, kind: SleepKind) =>
  t(locale, kind === "nap" ? "sleep.kind.nap" : "sleep.kind.night");

/**
 * Sesta or Sono noturno: two chips, pressed only for the kind that is stored or just tapped. A
 * sleep with no pick presses neither, and a line under the row says what its start hour counts it
 * as. A pressed chip that was never stored looked like a pick the parent had made (#206).
 */
export function SleepKindRow({
  value,
  byStart,
  locale,
  onChange,
}: {
  value: SleepKind | null;
  /** What the start hour counts the sleep as, said while `value` is null. */
  byStart: SleepKind;
  locale: Locale;
  onChange: (value: SleepKind) => void;
}) {
  const label = t(locale, "sleep.kind");
  return (
    <>
      <Row label={label}>
        <span className="naptap-edit-pair" role="group" aria-label={label}>
          {KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className="naptap-edit-chip naptap-edit-pick-one"
              data-sleep-kind={kind}
              aria-pressed={value === kind}
              onClick={() => onChange(kind)}
            >
              {kindLabel(locale, kind)}
            </button>
          ))}
        </span>
      </Row>
      {value === null ? (
        <p className="naptap-muted naptap-edit-kind-hint" data-testid="sleep-kind-by-start">
          {fill(t(locale, "sleep.kindByStart"), { kind: kindLabel(locale, byStart) })}
        </p>
      ) : null}
    </>
  );
}
