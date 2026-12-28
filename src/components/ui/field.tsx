"use client";

import { cn } from "cn";
import { useId } from "react";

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
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-mist p-1 sm:inline-grid sm:auto-cols-[minmax(4.5rem,1fr)]">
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
