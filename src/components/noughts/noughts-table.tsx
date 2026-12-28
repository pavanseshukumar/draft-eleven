"use client";

import { Check, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar } from "@/components/layout/screen";
import { isMine, Table, turnTitle, type Seat } from "@/components/play/table";
import { useCardSet } from "@/components/play/use-card-set";
import { Button } from "@/components/ui/button";
import { groupPlayers, type CardPlayer } from "@/domain/cards/cards";
import { cellCriteria, sideToPlay, squaresHeld, stealsLeft, usedPlayers, type NoughtsSession, type NoughtsSide } from "@/domain/noughts/noughts";
import { AnswerSheet } from "./answer-sheet";
import { Grid, Mark } from "./grid";

export function NoughtsTable({
  match,
  seat,
  onAnswer,
  onPass,
}: {
  match: NoughtsSession;
  seat: Seat;
  onAnswer: (cell: number, player: CardPlayer) => void;
  onPass: () => void;
}) {
  const side = sideToPlay(match);
  const mine = isMine(seat, side);
  const { set, failed, retry } = useCardSet(match.format);
  const players = useMemo(() => (set ? groupPlayers(set.cards) : null), [set]);
  /** The square being answered. It belongs to one turn, so it closes by itself when the turn ends. */
  const [picked, setPicked] = useState<{ turn: number; cell: number } | null>(null);
  const cell = mine && picked?.turn === match.turns.length ? picked.cell : null;

  return (
    <Table
      game="noughts"
      side={side}
      title={turnTitle(seat, side, match.names[side])}
      seat={seat}
      header={<LastTurn match={match} mine={mine} />}
      bar={
        <Bar className="flex items-center gap-4 p-3 pl-5">
          <ul aria-label="Squares held" className="grid min-w-0 flex-1 grid-cols-2 gap-3">
            {match.names.map((name, i) => (
              <li key={i} className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm"><Mark side={i} className="size-4 shrink-0 text-bright" /> <span className="truncate">{name}</span></span>
                <span className="block text-sm leading-tight">
                  <strong className="text-lg font-semibold text-bright">{squaresHeld(match, i as NoughtsSide)}</strong>
                  {stealsLeft(match, i as NoughtsSide) > 0 ? " and a steal" : ""}
                </span>
              </li>
            ))}
          </ul>
          {mine && <Button variant="white" disabled={seat.busy} onClick={onPass}>Pass</Button>}
        </Bar>
      }
    >
      <div className="pt-3"><Grid match={match} onPick={mine && !seat.busy ? (c) => setPicked({ turn: match.turns.length, cell: c }) : undefined} /></div>
      {cell !== null && (
        <AnswerSheet
          key={cell}
          criteria={cellCriteria(match, cell)}
          side={side}
          clock={seat.clock}
          stealFrom={match.cells[cell] ? match.names[1 - side] : null}
          players={players}
          used={usedPlayers(match)}
          busy={seat.busy}
          failed={failed}
          onRetry={retry}
          onAnswer={(p) => onAnswer(cell, p)}
          onClose={() => setPicked(null)}
        />
      )}
    </Table>
  );
}

/** What just happened stays on screen, so both players can read it. */
function LastTurn({ match, mine }: { match: NoughtsSession; mine: boolean }) {
  const turn = match.turns.at(-1);
  if (!turn || turn.result === "passed")
    return (
      <h2 className="text-2xl" aria-live="polite">
        {turn && `${match.names[turn.side]} passed. `}{mine ? "Pick a square, then name a player who fits." : `${match.names[sideToPlay(match)]} is picking a square.`}
      </h2>
    );
  const who = match.names[turn.side];
  const right = turn.result !== "missed";
  const Icon = right ? Check : X;
  return (
    <div aria-live="polite">
      <h2 className="flex items-start gap-2.5 text-2xl"><Icon className="mt-1 size-6 shrink-0" strokeWidth={2.5} aria-hidden="true" /> {turn.name} is {right ? "right" : "wrong"}</h2>
      <p className="mt-1.5">
        {right
          ? turn.result === "stolen" ? `${who} steals the square.` : `The square is ${who}'s.`
          : `Doesn't fit ${turn.failed.length > 0 ? turn.failed.join(" or ") : "both together"}.`}
      </p>
    </div>
  );
}
