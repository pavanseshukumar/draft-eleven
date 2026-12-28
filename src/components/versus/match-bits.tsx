import { Repeat, Swords, Trophy } from "lucide-react";
import { sideTone } from "@/components/duel/side-tone";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Sticky strip in the colour of the player whose turn it is. */
export function TurnBanner({ side, eyebrow, title, children }: { side: number; eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div
      className={cn(
        "sticky top-14 z-30 -mx-4 mb-4 flex items-center gap-3 px-4 py-2.5 shadow-lg sm:top-16 sm:mx-0 sm:rounded-lg sm:px-5",
        sideTone(side).solid,
      )}
      aria-live="polite"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.7rem] font-bold tracking-[0.16em] uppercase opacity-75">{eyebrow}</p>
        <p className="truncate font-heading text-lg leading-tight font-extrabold sm:text-xl">{title}</p>
      </div>
      {children}
    </div>
  );
}

export function ScoreStrip({ entries, active }: { entries: { name: string; score: number; note?: string }[]; active: number | null }) {
  return (
    <ul className={cn("mb-4 grid gap-2", entries.length === 4 ? "grid-cols-2 sm:grid-cols-4" : entries.length === 3 ? "grid-cols-3" : "grid-cols-2")} aria-label="Scores">
      {entries.map((e, i) => (
        <li
          key={i}
          className={cn("surface flex items-center justify-between gap-2 px-3 py-2", i === active && cn(sideTone(i).ring, sideTone(i).soft))}
        >
          <span className="min-w-0">
            <span className={cn("block truncate text-sm font-semibold", sideTone(i).text)}>{e.name}</span>
            {e.note && <span className="block truncate text-xs text-muted-foreground">{e.note}</span>}
          </span>
          <span className="tnum font-heading text-2xl font-extrabold">{e.score}</span>
        </li>
      ))}
    </ul>
  );
}

export function ResultBanner({
  winner,
  eyebrow,
  title,
  detail,
  onRematch,
  onNew,
}: {
  winner: number | null;
  eyebrow: string;
  title: string;
  detail: string;
  onRematch: () => void;
  onNew: () => void;
}) {
  return (
    <section
      className={cn("surface mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6", winner !== null && sideTone(winner).ring)}
      aria-live="polite"
    >
      <div className="flex min-w-0 items-start gap-4">
        <Trophy className={cn("mt-1 size-8 shrink-0", winner !== null ? sideTone(winner).text : "text-muted-foreground")} aria-hidden="true" />
        <div className="min-w-0">
          <p className="eyebrow mb-1">{eyebrow}</p>
          <h2 className="font-heading text-2xl font-extrabold break-words sm:text-3xl">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button className="h-10 px-4" onClick={onRematch}><Repeat /> Rematch</Button>
        <Button className="h-10 px-4" variant="outline" onClick={onNew}><Swords /> New match</Button>
      </div>
    </section>
  );
}
