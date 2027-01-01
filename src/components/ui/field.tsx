"use client";

import { cn } from "cn";
import { Eye, EyeOff, Minus, Plus } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "./button";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      // 16px or more, so iPhones don't zoom in on focus.
      className={cn(
        "h-13 w-full min-w-0 rounded-2xl border border-transparent bg-mist px-4 text-base text-ink transition-colors placeholder:text-quiet focus:border-ink focus:bg-white focus:outline-none disabled:opacity-50 aria-invalid:border-bad",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A short code, one box per letter. A single invisible field lies over the boxes,
 * so typing, deleting, pasting and screen readers work as in any other field.
 */
export function CodeInput({ length, value, onChange, ...props }: Omit<React.ComponentProps<"input">, "value" | "onChange"> & { length: number; value: string; onChange: (value: string) => void }) {
  return (
    <div className="group relative grid min-w-0 flex-1 auto-cols-fr grid-flow-col gap-1.5">
      <input
        type="text"
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, length))}
        // Typing always carries on after the last letter, wherever the boxes were tapped.
        onSelect={(e) => {
          const { selectionStart, selectionEnd, value: v } = e.currentTarget;
          if (selectionStart === selectionEnd && selectionEnd !== v.length) e.currentTarget.setSelectionRange(v.length, v.length);
        }}
        className="peer absolute inset-0 z-10 w-full cursor-text text-base opacity-0"
        {...props}
      />
      {Array.from({ length }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn(
            "flex h-13 items-center justify-center rounded-2xl border border-transparent bg-white text-xl font-semibold transition-colors peer-aria-invalid:border-bad",
            i === Math.min(value.length, length - 1) && "group-focus-within:border-2 group-focus-within:border-ink",
          )}
        >
          {value[i] ?? (i === value.length && <span className="hidden h-6 w-0.5 animate-pulse rounded-full bg-ink group-focus-within:block" />)}
        </span>
      ))}
    </div>
  );
}

export function Field({ label, error, ...props }: React.ComponentProps<"input"> & { label: string; error?: string | null }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <Input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined} {...props} />
      {error && <FormError id={`${id}-e`}>{error}</FormError>}
    </div>
  );
}

/** A password that can be shown, to check it before sending. */
export function PasswordField({ label, className, ...props }: Omit<React.ComponentProps<"input">, "type"> & { label: string }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="relative">
        {/* Edge adds an eye of its own. */}
        <Input id={id} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={cn("pr-13 [&::-ms-reveal]:hidden", className)} {...props} />
        <button
          type="button"
          aria-label={shown ? "Hide password" : "Show password"}
          // Keeps the cursor in the field, so a phone's keyboard stays open.
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0 right-1 my-auto flex size-11 items-center justify-center rounded-xl text-quiet transition-colors duration-150 hover:text-ink"
        >
          <Icon className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function FormError({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <p id={id} role="alert" className="mt-2 text-sm font-medium text-bad">{children}</p>
  );
}

/** One choice from a few, all visible. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** What the current choice means. */
  hint?: React.ReactNode;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="grid auto-cols-[minmax(max-content,1fr)] grid-flow-col gap-1 rounded-2xl bg-mist p-1 sm:inline-grid sm:auto-cols-[minmax(4.5rem,1fr)]">
        {options.map((o) => (
          <label
            key={o.value}
            className="tnum flex h-11 items-center justify-center rounded-xl px-2 text-base font-medium whitespace-nowrap transition-colors duration-150 hover:bg-tint has-checked:bg-ink has-checked:font-semibold has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input type="radio" name={name} className="sr-only" checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
      {hint && <p className="mt-2 text-sm text-quiet">{hint}</p>}
    </fieldset>
  );
}

/** A few usual numbers, and any other between `min` and `max`. */
export function CountChoice({ label, value, options, min, max, onChange }: { label: string; value: number; options: readonly number[]; min: number; max: number; onChange: (value: number) => void }) {
  const [custom, setCustom] = useState(!options.includes(value));
  return (
    <div>
      <Choice<number | "custom">
        label={label}
        value={custom ? "custom" : value}
        options={[...options.map((n) => ({ value: n, label: String(n) })), { value: "custom", label: "Custom" }]}
        onChange={(next) => {
          setCustom(next === "custom");
          if (next !== "custom") onChange(next);
        }}
      />
      {custom && (
        <div role="group" aria-label={`${label}, custom`} className="mt-3 flex animate-appear items-center gap-3">
          <Button variant="soft" size="icon" aria-label="One fewer" disabled={value <= min} onClick={() => onChange(value - 1)}><Minus /></Button>
          <output aria-live="polite" className="tnum min-w-10 text-center text-xl font-semibold">{value}</output>
          <Button variant="soft" size="icon" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)}><Plus /></Button>
          <span className="text-sm text-quiet">{min} to {max}</span>
        </div>
      )}
    </div>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-4">
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-quiet">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden="true"
        className="relative h-8 w-13 shrink-0 rounded-full bg-line transition-colors duration-150 peer-checked:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:transition-transform after:duration-150 peer-checked:after:translate-x-5"
      />
    </label>
  );
}
