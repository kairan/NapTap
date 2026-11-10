"use client";

import { t, type MessageKey } from "@/naptap/i18n.ts";
import { AMOUNT_UNITS, type AmountUnit, type Locale } from "@/naptap/domain/types.ts";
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
    <div className="naptap-edit-row">
      <label className="naptap-edit-label" htmlFor="custom-amount">
        {t(locale, "eventType.amount")}
      </label>
      <span className="naptap-edit-value">
        <input
          id="custom-amount"
          data-field="custom-amount"
          className="naptap-edit-input naptap-edit-amount"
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
          className="naptap-edit-unit"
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
