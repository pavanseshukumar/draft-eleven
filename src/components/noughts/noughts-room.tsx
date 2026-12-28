"use client";

import { Check, X } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { AbandonMatch } from "@/components/versus/abandon-match";
import { ResultBanner, ScoreStrip, TurnBanner } from "@/components/versus/match-bits";
import { MatchSetup } from "@/components/versus/match-setup";
import { loadCardSet, useCardSet } from "@/components/versus/use-card-set";
import { groupPlayers, type CardPlayer } from "@/domain/cards/cards";
import { FORMATS, type Format } from "@/domain/config/formats";
import { NOUGHTS } from "@/domain/config/game-config";
import {
  abandonNoughts,
  answer,
  answersFor,
  cellCriteria,
  createNoughts,
  noughtsOutcome,
  pass,
  sideToPlay,
  squaresHeld,
  stealsLeft,
  usedPlayers,
  type NoughtsSession,
} from "@/domain/noughts/noughts";
import { randomSeed } from "@/domain/rng";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { noughtsStore } from "@/persistence/duel-store";
import { currentMatch } from "@/persistence/match-store";
import { newId } from "@/persistence/repository";
import { AnswerDialog } from "./answer-dialog";
import { NoughtsBoard } from "./noughts-board";

const now = () => new Date().toISOString();

interface Setup {
  format: Format;
  names: string[];
}

export function NoughtsRoom({ formats }: { formats: Format[] }) {
  const matches = useSyncExternalStore(noughtsStore.subscribe, noughtsStore.getAll, noughtsStore.getServer);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [cell, setCell] = useState<number | null>(null);
  const match = matches ? currentMatch(matches) : null;
  const { set, failed, retry } = useCardSet(match?.format ?? null);
  const players = useMemo(() => (set ? groupPlayers(set.cards) : null), [set]);

  if (!matches) return <PageSkeleton />;

  const start = async ({ format, names }: Setup) => {
    const created = createNoughts(newId(), randomSeed(), names, await loadCardSet(format), now(), format);
    if (match?.status === "in-progress") noughtsStore.save(abandonNoughts(match, now()));
    noughtsStore.save(created);
    setSetup(null);
  };

  const playing = match && !setup;
  const header = (
    <PageHeader
      eyebrow={playing ? `Versus · ${FORMATS[match.format].label}` : "Versus"}
      title="Noughts & Crosses"
      description="Name a cricketer who fits the row and the column to claim a square. Three in a row wins."
      actions={
        playing && match.status === "in-progress" ? (
          <AbandonMatch
            description="The match ends here with no result. You can then start a new one."
            onAbandon={() => {
              noughtsStore.save(abandonNoughts(match, now()));
              setSetup({ format: match.format, names: match.names });
            }}
          />
        ) : undefined
      }
    />
  );

  if (!playing) {
    return (
      <>
        {header}
        <MatchSetup
          formats={formats}
          initial={setup ?? undefined}
          playerCounts={[2]}
          startLabel="Start the match"
          rules={[
            "Pick a square, then name a player who fits both its row and its column.",
            "Get it right and the square is yours. Get it wrong and the turn passes.",
            "Feats count a whole career in the chosen format, for any team. An IPL hundred scored for RCB still counts in the CSK row if the player also played for CSK.",
            `Each side has ${pluralize(NOUGHTS.steals, "steal")}: name a different player for a square the other side holds.`,
            "A player can be used only once in a match.",
            "Most international players who retired before about 2003 aren't in the game.",
            `Three in a row wins. If the grid fills up, or ${NOUGHTS.maxBlankTurns} turns in a row go unanswered, whoever holds more squares wins.`,
          ]}
          onStart={start}
          onCancel={match ? () => setSetup(null) : undefined}
        />
      </>
    );
  }

  const side = sideToPlay(match);
  const finished = match.status === "finished";
  const outcome = finished ? noughtsOutcome(match) : null;
  const winner = outcome?.kind === "win" ? outcome.winner : null;
  const held = [squaresHeld(match, 0), squaresHeld(match, 1)];

  const act = (f: () => NoughtsSession) => {
    try {
      noughtsStore.save(f());
      setCell(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That didn't work.");
    }
  };

  return (
    <>
      {header}
      {outcome ? (
        <ResultBanner
          winner={winner}
          eyebrow={`Final result · ${FORMATS[match.format].label}`}
          title={winner === null ? "It's a draw" : `${match.names[winner]} wins`}
          detail={
            outcome.kind === "draw"
              ? `Nobody made three in a row, and both sides hold ${pluralize(held[0], "square")}.`
              : outcome.by === "line"
                ? "Three in a row."
                : `Nobody made three in a row, so squares decide it: ${held[outcome.winner]}–${held[1 - outcome.winner]}.`
          }
          onRematch={() =>
            start({ format: match.format, names: [match.names[1], match.names[0]] }).catch((e: Error) => toast.error(e.message))
          }
          onNew={() => setSetup({ format: match.format, names: match.names })}
        />
      ) : (
        <TurnBanner side={side} eyebrow={side === 0 ? "Crosses · pick a square" : "Noughts · pick a square"} title={`${match.names[side]}'s turn`}>
          <Button
            variant="outline"
            className="h-10 shrink-0 border-current/30 bg-black/10 px-3 text-current hover:bg-black/20 hover:text-current"
            onClick={() => act(() => pass(match, now()))}
          >
            Pass
          </Button>
        </TurnBanner>
      )}

      <ScoreStrip
        active={finished ? winner : side}
        entries={match.names.map((name, i) => ({
          name,
          score: held[i],
          note: finished ? undefined : stealsLeft(match, i as 0 | 1) > 0 ? `${pluralize(stealsLeft(match, i as 0 | 1), "steal")} left` : "No steals left",
        }))}
      />

      <LastTurn match={match} />
      <NoughtsBoard match={match} onPick={setCell} />

      {finished && players && <Answers match={match} players={players} />}

      {cell !== null && !finished && (
        <AnswerDialog
          key={cell}
          criteria={cellCriteria(match, cell)}
          steal={match.cells[cell] ? match.names[1 - side] : null}
          players={players}
          used={usedPlayers(match)}
          failed={failed}
          onRetry={retry}
          onAnswer={(p) => act(() => answer(match, cell, p, now()))}
          onClose={() => setCell(null)}
        />
      )}
    </>
  );
}

/** What just happened, kept on screen so both players can read it. */
function LastTurn({ match }: { match: NoughtsSession }) {
  const turn = match.turns.at(-1);
  const right = turn?.result === "claimed" || turn?.result === "stolen";
  const who = turn ? match.names[turn.side] : "";
  const text = !turn
    ? `${match.names[0]} starts.`
    : turn.result === "passed"
      ? `${who} passed.`
      : turn.result === "claimed"
        ? `${turn.name} is right. Square to ${who}.`
        : turn.result === "stolen"
          ? `${turn.name} is right. ${who} steals the square!`
          : `${turn.name} is wrong for ${who}. Doesn't fit: ${turn.failed.length ? turn.failed.join(", ") : "both headings together"}.`;
  return (
    <p className="mb-4 flex min-h-10 items-center justify-center gap-2 text-center text-sm" role="status">
      {turn && turn.result !== "passed" && (right ? <Check className="size-4 shrink-0 text-victory" aria-hidden="true" /> : <X className="size-4 shrink-0 text-error" aria-hidden="true" />)}
      <span className={cn(!turn && "text-muted-foreground")}>{text}</span>
    </p>
  );
}

function Answers({ match, players }: { match: NoughtsSession; players: CardPlayer[] }) {
  return (
    <section aria-labelledby="answers-h" className="mt-8">
      <h2 id="answers-h" className="mb-3 font-heading text-lg font-bold">Who you could have named</h2>
      <ul className="grid gap-2 sm:grid-cols-3">
        {match.cells.map((_, cell) => {
          const all = answersFor(match, cell, players);
          const [a, b] = cellCriteria(match, cell);
          return (
            <li key={cell} className="surface p-3 text-sm">
              <p className="text-xs text-muted-foreground">{a.label} × {b.label}</p>
              <p className="mt-1 font-medium">{all.slice(0, 3).map((p) => p.name).join(", ")}</p>
              {all.length > 3 && <p className="tnum mt-0.5 text-xs text-muted-foreground">and {all.length - 3} more</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
