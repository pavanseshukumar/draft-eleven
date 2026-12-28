"use client";

import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar } from "@/components/layout/screen";
import { NameSearch } from "@/components/play/name-search";
import { Table, type Seat } from "@/components/play/table";
import { useCardSet } from "@/components/play/use-card-set";
import { Button } from "@/components/ui/button";
import { SideDot } from "@/components/ui/row";
import { Sheet } from "@/components/ui/sheet";
import { groupPlayers, type CardPlayer } from "@/domain/cards/cards";
import { WHOAMI } from "@/domain/config/game-config";
import { lockedOut, whoPhase, whoRound, whoScores, worth, type WhoRound, type WhoSession } from "@/domain/whoami/whoami";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

export function WhoTable({ match, seat, onBuzz, onGuess }: { match: WhoSession; seat: Seat; onBuzz: () => void; onGuess: (player: CardPlayer) => void }) {
  const round = whoRound(match)!;
  const phase = whoPhase(match);
  const scores = whoScores(match);
  const { set, failed, retry } = useCardSet(match.format);
  const players = useMemo(() => (set ? groupPlayers(set.cards) : null), [set]);
  const me = seat.viewer ?? null;
  const answering = phase === "answering" && round.buzz === me && me !== null;
  const out = me !== null && lockedOut(round, me);
  /** The attempt whose search was closed, to read the clues again. */
  const attempt = `${match.rounds.length}:${round.wrong.length}`;
  const [closed, setClosed] = useState<string | null>(null);
  const name = (side: number) => (side === me ? "You" : match.names[side]);

  return (
    <Table
      game="whoami"
      side={round.buzz ?? round.winner ?? me ?? 0}
      title={`Player ${match.rounds.length} of ${match.length}`}
      seat={seat}
      header={
        <div aria-live="polite" className="flex min-h-19 flex-col justify-center">
          {phase === "reveal" ? (
            <>
              <h2 className="text-3xl">{round.answer!.name}</h2>
              <p className="mt-1">{round.answer!.line}. <strong className="font-semibold">{round.winner === null ? "Nobody got it." : `${name(round.winner)} ${round.winner === me ? "get" : "gets"} ${pluralize(round.points, "point")}.`}</strong></p>
            </>
          ) : phase === "answering" ? (
            <>
              <h2 className="text-3xl">{name(round.buzz!)} buzzed</h2>
              <p className="mt-1">{answering ? "Name the player before the time runs out." : `For ${pluralize(worth(round), "point")}. If it's wrong, the clues carry on.`}</p>
            </>
          ) : (
            <>
              <h2 className="text-3xl">Who am I?</h2>
              <p className="mt-1">Worth {pluralize(worth(round), "point")} now.</p>
            </>
          )}
        </div>
      }
      bar={
        me === null ? undefined : (
          <Bar className="p-3">
            {answering ? (
              <Button variant="white" size="lg" className="w-full rounded-2xl sm:w-full" onClick={() => setClosed(null)}>Name the player</Button>
            ) : (
              <Button
                variant="white"
                size="lg"
                className="w-full rounded-2xl sm:w-full"
                disabled={phase !== "clues" || out}
                onClick={() => {
                  setClosed(null);
                  onBuzz();
                }}
              >
                {out && phase !== "reveal" ? "Out until the next player" : phase === "reveal" ? (match.rounds.length < match.length ? "Next player coming up" : "Final scores coming up") : "Buzz"}
              </Button>
            )}
          </Bar>
        )
      }
    >
      <ul aria-label="Points" className="flex flex-wrap gap-x-5 gap-y-1 pt-1 pb-3">
        {match.names.map((n, i) => (
          <li key={i} className={cn("flex max-w-full min-w-0 items-center gap-1.5 text-sm", phase !== "reveal" && lockedOut(round, i) && "text-quiet line-through")}>
            <SideDot side={i} /> <span className="truncate">{i === me ? "You" : n}</span> <strong className="tnum text-lg leading-none font-semibold">{scores[i]}</strong>
          </li>
        ))}
      </ul>
      <Clues round={round} />
      {round.wrong.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {round.wrong.map((w) => (
            <li key={w.side} className="flex items-center gap-2"><X className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" /> {w.name === null ? `${name(w.side)} ran out of time.` : `${name(w.side)} said ${w.name}.`}</li>
          ))}
        </ul>
      )}
      <Sheet
        open={answering && closed !== attempt}
        keyboard
        side={me ?? 0}
        clock={seat.clock}
        onOpenChange={(open) => !open && setClosed(attempt)}
        title="Who am I?"
        description="Tap a name to answer. If it's wrong, you're out until the next player."
      >
        <NameSearch key={attempt} players={players} busy={seat.busy} failed={failed} onRetry={retry} onAnswer={onGuess}>
          <Clues round={round} />
        </NameSearch>
      </Sheet>
    </Table>
  );
}

/** Newest at the bottom, with room kept for the ones to come, so nothing moves as they arrive. */
function Clues({ round }: { round: WhoRound }) {
  return (
    <ol aria-live="polite" className="space-y-1.5">
      {Array.from({ length: WHOAMI.clues }, (_, i) => {
        const clue = round.clues[i];
        const latest = i === round.clues.length - 1 && !round.answer;
        return (
          <li
            key={i}
            aria-hidden={!clue}
            className={cn("flex min-h-13 items-center gap-3 rounded-2xl px-4 py-2 transition-colors", latest ? "bg-tint font-semibold" : clue ? "bg-mist" : "ring-1 ring-line ring-inset")}
          >
            {clue && <span className="animate-roll-in">{clue}</span>}
          </li>
        );
      })}
    </ol>
  );
}
