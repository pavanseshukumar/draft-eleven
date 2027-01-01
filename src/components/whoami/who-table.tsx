"use client";

import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { Dock, DockNote } from "@/components/layout/screen";
import { Shirt } from "./shirt";
import { NameSearch } from "@/components/play/name-search";
import { Scores, Table, type Seat } from "@/components/play/table";
import { useCardSet } from "@/components/play/use-card-set";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { groupPlayers, type CardPlayer } from "@/domain/cards/cards";
import { WHOAMI } from "@/domain/config/game-config";
import { lockedOut, whoPhase, whoRound, whoScores, worth, type WhoRound, type WhoSession } from "@/domain/whoami/whoami";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

export function WhoTable({ game, match, seat, onBuzz, onGuess }: { game: "whoami" | "jersey"; match: WhoSession; seat: Seat; onBuzz: () => void; onGuess: (player: CardPlayer) => void }) {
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
  const question = game === "jersey" ? "Who wore this?" : "Who am I?";
  const name = (side: number) => (side === me ? "You" : match.names[side]);

  return (
    <Table
      game={game}
      side={round.buzz ?? round.winner ?? me ?? 0}
      title={`${game === "jersey" ? "Shirt" : "Player"} ${match.rounds.length} of ${match.length}`}
      seat={seat}
      header={
        <div className="flex items-center justify-between gap-4">
        <div aria-live="polite" className="flex min-h-19 min-w-0 flex-col justify-center">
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
              <h2 className="text-3xl">{question}</h2>
              <p className="mt-1">Worth {pluralize(worth(round), "point")} now.</p>
            </>
          )}
        </div>
        {round.shirt && <Shirt shirt={round.shirt} className="h-24 shrink-0 md:h-28" />}
        </div>
      }
      strip={<Scores name="Points" players={match.names.map((n, i) => ({ side: i, name: i === me ? "You" : n, score: scores[i], out: phase !== "reveal" && lockedOut(round, i) }))} />}
      dock={
        me !== null && (
          <Dock>
            {answering ? (
              <Button className="flex-1" onClick={() => setClosed(null)}>Name the player</Button>
            ) : phase === "clues" && !out ? (
              <Button
                className="flex-1 text-lg"
                onClick={() => {
                  setClosed(null);
                  onBuzz();
                }}
              >
                Buzz
              </Button>
            ) : (
              <DockNote>{phase === "reveal" ? (match.rounds.length < match.length ? game === "jersey" ? "Next shirt coming up" : "Next player coming up" : "Final scores coming up") : out ? game === "jersey" ? "Out until the next shirt" : "Out until the next player" : `${name(round.buzz!)} is answering`}</DockNote>
            )}
          </Dock>
        )
      }
    >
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
        side={me}
        clock={seat.clock}
        onOpenChange={(open) => !open && setClosed(attempt)}
        title={question}
        description={`Tap a name to answer. If it's wrong, you're out until the next ${game === "jersey" ? "shirt" : "player"}.`}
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
