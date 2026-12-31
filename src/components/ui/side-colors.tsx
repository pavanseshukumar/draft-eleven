"use client";

import { createContext, useContext, useId } from "react";
import { Check } from "lucide-react";
import { Slot } from "radix-ui";
import { COLORS } from "@/domain/colors";
import { cn } from "@/lib/utils";

const Colors = createContext<number[] | null>(null);

/** Inside a match, says which colour each side chose. Elsewhere a side's number is its colour. */
export const SideColors = Colors.Provider;

/** The `data-side` for a side of the match. Null is nobody: the app's own colour. */
export function useSideColor<T extends number | null | undefined>(side: T): number | Extract<T, undefined> {
  const colors = useContext(Colors);
  if (side === null) return 0;
  if (side === undefined) return side as Extract<T, undefined>;
  return colors?.[side as number] ?? (side as number);
}

/** Puts a side's colours on the one element inside it, for lists where a hook can't be called. */
export function SideTint({ side, children }: { side: number | undefined; children: React.ReactNode }) {
  return <Slot.Root data-side={useSideColor(side)}>{children}</Slot.Root>;
}

/** Every colour at once. Ones that belong to someone else show their initial. */
export function ColorPicker({ label, value, takenBy, swaps = false, onChange }: { label: string; value: number; /** Name of whoever has a colour. */ takenBy: (color: number) => string | undefined; /** Taking someone's colour gives them this one. */ swaps?: boolean; onChange: (color: number) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="grid max-w-sm grid-cols-6 justify-items-center gap-y-2">
        {COLORS.map((color, i) => {
          const holder = i === value ? undefined : takenBy(i);
          const blocked = holder !== undefined && !swaps;
          return (
            <label
              key={color}
              data-side={i}
              title={color}
              className={cn(
                "flex size-11 items-center justify-center rounded-full border-2 border-white bg-mark text-sm font-semibold text-white outline-2 outline-transparent transition-[outline-color,opacity] has-checked:outline-ink has-focus-visible:outline-ink",
                blocked ? "cursor-default opacity-35" : "active:opacity-80",
              )}
            >
              <input type="radio" name={name} className="sr-only" checked={i === value} disabled={blocked} onChange={() => onChange(i)} />
              <span className="sr-only">{color}{holder && `, ${holder} has it`}</span>
              {i === value ? <Check className="size-5" strokeWidth={3} aria-hidden="true" /> : holder && <span aria-hidden="true">{[...holder][0]?.toUpperCase()}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
