"use client";

import { FieldLegend, FieldSet } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export function ChoiceGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <FieldSet className="min-w-0 gap-2 border-0 p-0">
      <FieldLegend variant="label">{label}</FieldLegend>
      <ToggleGroup
        value={[value]}
        onValueChange={(next) => {
          const picked = next[0];
          if (picked) onChange(picked);
        }}
        spacing={2}
        className="w-full"
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            variant="outline"
            className="h-auto min-h-11 flex-1 whitespace-normal px-2 py-2 text-center"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FieldSet>
  );
}
