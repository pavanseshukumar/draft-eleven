"use client";

import { cn } from "cn";
import { useSideColor } from "./side-colors";

/** The number at the end of a row. */
export function Chip({ value, unit, strong = false, side }: { value: React.ReactNode; unit?: string; strong?: boolean; side?: number }) {
  return (
    <span
      data-side={useSideColor(side)}
      className={cn(
        "flex h-13 min-w-19 shrink-0 flex-col items-center justify-center rounded-[14px] px-2.5 transition-colors",
        strong ? "bg-ink text-white" : side === undefined ? "bg-mist" : "bg-tint text-ink",
      )}
    >
      <span className="text-lg leading-tight font-semibold">{value}</span>
      {unit && <span className={cn("text-xs leading-tight", !strong && side === undefined && "text-quiet")}>{unit}</span>}
    </span>
  );
}

/** Name, small print and a chip: how players, games and matches are all listed. */
export function RowText({ name, note, className }: { name: React.ReactNode; note?: React.ReactNode; className?: string }) {
  return (
    <span className={cn("min-w-0 flex-1 text-left", className)}>
      <span className="block text-lg font-semibold">{name}</span>
      {note && <span className="block text-sm text-quiet">{note}</span>}
    </span>
  );
}

const LINE = "flex min-h-19 items-center justify-between gap-4 py-2.5";
export const ROW = `${LINE} w-full`;
/** For rows that can be tapped. The highlight reaches past the text to the edge of the sheet's padding. */
export const TAP_ROW = `${LINE} -mx-3 w-[calc(100%+1.5rem)] rounded-2xl px-3 transition-colors duration-150 hover:bg-mist active:bg-tint disabled:opacity-60`;

/** A player's initial in their colour. The name always stands beside it. */
export function SideMark({ side, name, className }: { side: number; name: string; className?: string }) {
  return (
    <span data-side={useSideColor(side)} aria-hidden="true" className={cn("flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-base font-semibold text-ink", className)}>
      {[...name][0]?.toUpperCase()}
    </span>
  );
}

export const SideDot = ({ side }: { side: number }) => <span data-side={useSideColor(side)} aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full bg-mark" />;
