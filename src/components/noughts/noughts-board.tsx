import { Circle, X } from "lucide-react";
import { FranchiseBadge } from "@/components/brand/franchise-badge";
import { sideTone } from "@/components/duel/side-tone";
import type { Criterion } from "@/domain/noughts/criteria";
import { canPlay, cellCriteria, winningLine, type NoughtsSession, type NoughtsSide } from "@/domain/noughts/noughts";
import { cn } from "@/lib/utils";

/** The first player is crosses, the second noughts. */
export function SideMark({ side, className }: { side: NoughtsSide; className?: string }) {
  const Icon = side === 0 ? X : Circle;
  return <Icon className={cn(sideTone(side).text, className)} strokeWidth={3} aria-hidden="true" />;
}

function Heading({ criterion }: { criterion: Criterion }) {
  if (criterion.kind === "feat")
    return <span className="text-center text-[0.7rem] leading-tight font-semibold text-balance sm:text-sm">{criterion.label}</span>;
  return (
    <span className="flex min-w-0 flex-col items-center gap-1 text-center">
      <FranchiseBadge short={criterion.short} primary={criterion.primary} secondary={criterion.secondary} />
      <span className="text-[0.65rem] leading-tight text-muted-foreground sm:text-xs">{criterion.label}</span>
    </span>
  );
}

export function NoughtsBoard({ match, onPick }: { match: NoughtsSession; onPick: (cell: number) => void }) {
  const line = winningLine(match);
  return (
    <div className="mx-auto grid max-w-2xl grid-cols-[4.25rem_repeat(3,minmax(0,1fr))] gap-1.5 sm:grid-cols-[7rem_repeat(3,minmax(0,1fr))] sm:gap-2.5">
      <span />
      {match.cols.map((c) => (
        <div key={c.id} className="flex items-end justify-center px-0.5 pb-1"><Heading criterion={c} /></div>
      ))}
      {match.rows.map((row, r) => (
        <div key={row.id} className="contents">
          <div className="flex items-center justify-center"><Heading criterion={row} /></div>
          {match.cols.map((_, c) => {
            const cell = r * 3 + c;
            const claim = match.cells[cell];
            const open = canPlay(match, cell);
            const [a, b] = cellCriteria(match, cell).map((k) => k.label);
            return (
              <button
                key={cell}
                type="button"
                disabled={!open}
                onClick={() => onPick(cell)}
                aria-label={`${a} and ${b}: ${claim ? `${match.names[claim.side]}, ${claim.name}${open ? ", steal" : ""}` : "empty"}`}
                className={cn(
                  "flex aspect-square min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border bg-card p-1 transition-colors",
                  open && "cursor-pointer hover:bg-accent",
                  claim && cn(sideTone(claim.side).ring, sideTone(claim.side).soft),
                  line && !line.includes(cell) && "opacity-40",
                  line?.includes(cell) && "border-2",
                )}
              >
                {claim ? (
                  <>
                    <SideMark side={claim.side} className="size-6 shrink-0 animate-in duration-200 zoom-in-50 sm:size-12" />
                    <span className="line-clamp-2 w-full text-center text-[0.65rem] leading-tight font-semibold break-words sm:text-sm">{claim.name}</span>
                    {open && <span className="text-[0.6rem] leading-none text-muted-foreground sm:text-xs">Steal</span>}
                  </>
                ) : (
                  open && <span className="text-xl text-muted-foreground/60" aria-hidden="true">+</span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
