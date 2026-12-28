"use client";

import { Swords } from "lucide-react";
import { useId, useState } from "react";
import { sideTone } from "@/components/duel/side-tone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FORMATS, type Format } from "@/domain/config/formats";
import { MAX_NAME_LENGTH } from "@/domain/names";
import { cn } from "@/lib/utils";

/** A row of large toggle buttons with a label, for setup forms. */
export function ChoiceRow<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <p id={id} className="text-sm font-medium">{label}</p>
      <ToggleGroup
        type="single"
        variant="outline"
        value={String(value)}
        onValueChange={(v) => {
          const picked = options.find((o) => String(o.value) === v);
          if (picked) onChange(picked.value);
        }}
        aria-labelledby={id}
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={o.value}
            value={String(o.value)}
            className="tnum h-11 min-w-12 px-4 font-heading text-base font-bold data-[state=on]:border-gold data-[state=on]:bg-gold data-[state=on]:text-primary-foreground"
          >
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** The setup form shared by Trump Cards and Noughts & Crosses. */
export function MatchSetup({
  formats,
  initial,
  playerCounts,
  startLabel,
  rules,
  extra,
  onStart,
  onCancel,
}: {
  formats: Format[];
  initial?: { format: Format; names: string[] };
  playerCounts: number[];
  startLabel: string;
  rules: React.ReactNode[];
  extra?: React.ReactNode;
  /** Rejects, or throws, with a message to show when the match cannot be made. */
  onStart: (values: { format: Format; names: string[] }) => Promise<void>;
  onCancel?: () => void;
}) {
  const [format, setFormat] = useState<Format>(initial && formats.includes(initial.format) ? initial.format : formats[0]);
  const [count, setCount] = useState(initial?.names.length ?? playerCounts[0]);
  const [names, setNames] = useState(() => Array.from({ length: Math.max(...playerCounts) }, (_, i) => initial?.names[i] ?? ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form
        className="surface space-y-6 p-5 sm:p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await onStart({ format, names: names.slice(0, count) });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not start the match.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div>
          <h2 className="font-heading text-lg font-bold">Who&apos;s playing?</h2>
          <p className="mt-1 text-sm text-muted-foreground">Everyone shares one device.</p>
        </div>

        <ChoiceRow label="Format" value={format} options={formats.map((f) => ({ value: f, label: FORMATS[f].label }))} onChange={setFormat} />
        {playerCounts.length > 1 && (
          <ChoiceRow
            label="Number of players"
            value={count}
            options={playerCounts.map((n) => ({ value: n, label: String(n) }))}
            onChange={setCount}
          />
        )}
        {extra}

        <div className="grid gap-4 sm:grid-cols-2" role="group" aria-label="Player names">
          {names.slice(0, count).map((name, i) => (
            <label key={i} className="block space-y-1.5">
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className={cn("size-2 rounded-full", sideTone(i).dot)} aria-hidden="true" />
                {i === 0 ? "Goes first" : `Player ${i + 1}`}
              </span>
              <Input
                value={name}
                maxLength={MAX_NAME_LENGTH}
                placeholder={`Name (Player ${i + 1})`}
                autoComplete="off"
                className="h-10"
                onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
              />
            </label>
          ))}
        </div>

        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" className="h-11 px-5" disabled={busy}>
            <Swords /> {busy ? "Starting…" : startLabel}
          </Button>
          {onCancel && (
            <Button type="button" variant="ghost" size="lg" className="h-11 px-4" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>

      <aside className="surface space-y-4 p-5 text-sm" aria-label="How to play">
        <h2 className="font-heading font-bold">How to play</h2>
        <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
          {rules.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
