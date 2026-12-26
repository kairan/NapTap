"use client";

import { t } from "@/naptap/i18n.ts";
import type { Locale, SleepKind } from "@/naptap/domain/types.ts";
import { Row } from "./rows.tsx";

const KINDS: SleepKind[] = ["nap", "night"];

/** Soneca or Sono noturno: two chips, the shown kind pressed. */
export function SleepKindRow({
  value,
  locale,
  onChange,
}: {
  value: SleepKind;
  locale: Locale;
  onChange: (value: SleepKind) => void;
}) {
  const label = t(locale, "sleep.kind");
  return (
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
            {t(locale, kind === "nap" ? "sleep.kind.nap" : "sleep.kind.night")}
          </button>
        ))}
      </span>
    </Row>
  );
}
