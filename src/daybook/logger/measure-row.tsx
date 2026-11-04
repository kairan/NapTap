"use client";

import { t, type MessageKey } from "@/daybook/i18n.ts";
import { AMOUNT_UNITS, type AmountUnit, type Locale } from "@/daybook/domain/types.ts";
import type { MeasureField } from "./measure-field.ts";

export function MeasureRow({
  field,
  locale,
  onEdit,
}: {
  field: MeasureField;
  locale: Locale;
  onEdit: () => void;
}) {
  if (!field.takesAmount) return null;
  return (
    <div className="sky-ed-row">
      <label className="sky-ed-label" htmlFor="custom-amount">
        {t(locale, "eventType.amount")}
      </label>
      <span className="sky-ed-val">
        <input
          id="custom-amount"
          data-field="custom-amount"
          className="sky-ed-input sky-ed-amount"
          inputMode="decimal"
          autoComplete="off"
          value={field.text}
          onChange={(event) => {
            field.setText(event.target.value);
            onEdit();
          }}
        />
        <select
          aria-label={t(locale, "eventType.amount")}
          className="sky-ed-unit"
          value={field.unit}
          onChange={(event) => {
            field.setUnit(event.target.value as AmountUnit);
            onEdit();
          }}
        >
          {AMOUNT_UNITS.map((choice) => (
            <option key={choice} value={choice}>
              {t(locale, `unit.${choice}` satisfies MessageKey)}
            </option>
          ))}
        </select>
      </span>
    </div>
  );
}
