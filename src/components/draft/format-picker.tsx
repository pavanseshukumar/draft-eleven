"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FORMATS, type Format } from "@/domain/config/formats";

export function FormatPicker({ value, options, onChange }: { value: Format; options: Format[]; onChange: (f: Format) => void }) {
  return (
    <div className="space-y-2">
      <p id="format-label" className="text-sm font-medium">Format</p>
      <ToggleGroup
        type="single"
        variant="outline"
        value={value}
        onValueChange={(v) => v && onChange(v as Format)}
        aria-labelledby="format-label"
        aria-describedby="format-help"
      >
        {options.map((f) => (
          <ToggleGroupItem
            key={f}
            value={f}
            className="h-11 min-w-16 px-4 font-heading text-base font-bold data-[state=on]:border-gold data-[state=on]:bg-gold data-[state=on]:text-primary-foreground"
          >
            {FORMATS[f].label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p id="format-help" className="text-sm text-muted-foreground" aria-live="polite">{FORMATS[value].tagline}</p>
    </div>
  );
}
