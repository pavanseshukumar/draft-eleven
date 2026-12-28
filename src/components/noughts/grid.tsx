"use client";

import { Circle, Plus, X } from "lucide-react";
import { SideTint } from "@/components/ui/side-colors";
import type { Criterion } from "@/domain/noughts/criteria";
import { canPlay, cellCriteria, winningLine, type NoughtsSession } from "@/domain/noughts/noughts";
import { cn } from "@/lib/utils";

/** The first player is crosses, the second noughts. */
export function Mark({ side, className }: { side: number; className?: string }) {
  const Icon = side === 0 ? X : Circle;
  return <Icon className={className} strokeWidth={2.75} aria-hidden="true" />;
}

function Heading({ criterion }: { criterion: Criterion }) {
  return criterion.kind === "feat" ? (
    <span className="text-xs leading-tight font-semibold text-balance sm:text-sm">{criterion.label}</span>
  ) : (
    <span>
      <span className="block text-base font-semibold sm:text-lg">{criterion.short}</span>
      <span className="block text-xs leading-tight text-quiet max-sm:sr-only">{criterion.label}</span>
    </span>
  );
}

/** `onPick` is left out when this device can only look. */
export function Grid({ match, onPick }: { match: NoughtsSession; onPick?: (cell: number) => void }) {
  const line = winningLine(match);
  return (
    <div className="mx-auto grid max-w-xl grid-cols-[3.5rem_repeat(3,minmax(0,1fr))] gap-1.5 sm:grid-cols-[7rem_repeat(3,minmax(0,1fr))] sm:gap-2">
      <span />
      {match.cols.map((c) => <div key={c.id} className="flex min-h-11 items-end justify-center px-0.5 pb-1.5 text-center"><Heading criterion={c} /></div>)}
      {match.rows.map((row, r) => (
        <div key={row.id} className="contents">
          <div className="flex items-center pr-1"><Heading criterion={row} /></div>
          {match.cols.map((_, c) => {
            const cell = r * 3 + c;
            const claim = match.cells[cell];
            const open = onPick !== undefined && canPlay(match, cell);
            const [a, b] = cellCriteria(match, cell).map((k) => k.label);
            return (
              <SideTint key={cell} side={claim?.side}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onPick?.(cell)}
                aria-label={`${a} and ${b}: ${claim ? `${match.names[claim.side]}, ${claim.name}${open ? ", steal" : ""}` : "empty"}`}
                className={cn(
                  "flex aspect-square min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl px-0.5 py-1 transition-[background-color,opacity] duration-150",
                  claim ? "bg-tint text-ink" : "bg-mist",
                  open && !claim && "hover:bg-tint active:bg-bright",
                  line && !line.includes(cell) && "opacity-45",
                  line?.includes(cell) && "bg-ink text-white",
                )}
              >
                {open && !claim && <Plus className="size-5 text-quiet" strokeWidth={1.75} aria-hidden="true" />}
                {claim && (
                  <>
                    <Mark side={claim.side} className="size-6 animate-in duration-200 zoom-in-50 sm:size-9" />
                    <span className="line-clamp-2 w-full text-center text-[0.75rem] leading-tight font-medium break-words sm:text-sm">{claim.name}</span>
                  </>
                )}
              </button>
              </SideTint>
            );
          })}
        </div>
      ))}
    </div>
  );
}
