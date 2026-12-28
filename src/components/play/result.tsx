"use client";

import { useMemo } from "react";
import { XiList } from "@/components/draft/xi-list";
import { Screen, Wordmark } from "@/components/layout/screen";
import { Grid } from "@/components/noughts/grid";
import { statText } from "@/components/trumps/trump-table";
import { Chip, ROW, RowText, SideDot, SideMark } from "@/components/ui/row";
import { groupPlayers } from "@/domain/cards/cards";
import { FORMATS } from "@/domain/config/formats";
import { duelResult, type DuelSession } from "@/domain/duel/duel";
import { GAMES, summarize, type Match } from "@/domain/match/match";
import { answersFor, cellCriteria, type NoughtsSession } from "@/domain/noughts/noughts";
import { displayRating } from "@/domain/rating/display";
import { trumpStat, type TrumpSession } from "@/domain/trumps/trumps";
import { displayName, rollLabel } from "@/domain/types";
import { cn } from "@/lib/utils";
import { useCardSet } from "./use-card-set";

const UNIT: Record<Match["game"], [one: string, many: string]> = { draft: ["rating", "rating"], trumps: ["point", "points"], noughts: ["square", "squares"] };
const PLACE = ["Winner", "2nd", "3rd", "4th", "5th", "6th"];

/** A finished match, in the winner's colour. */
export function Result({ match, actions, note }: { match: Match; actions: React.ReactNode; note?: React.ReactNode }) {
  const { headline, detail, winner, players } = useMemo(() => summarize(match), [match]);
  return (
    <Screen
      side={winner ?? 0}
      top={
        <>
          <Wordmark />
          <span className="truncate font-medium">{GAMES[match.game].name}, {FORMATS[match.session.format ?? "ipl"].label}</span>
        </>
      }
      header={
        <>
          <h1 className="text-3xl break-words" aria-live="polite">{headline}</h1>
          <p className="mt-2 max-w-prose text-lg">{detail}</p>
          <div className="mt-6 flex flex-wrap gap-2">{actions}</div>
          {note && <p className="mt-3 text-sm">{note}</p>}
        </>
      }
    >
      <ol>
        {players.map((p) => (
          <li key={p.side} className={ROW}>
            <SideMark side={p.side} name={p.name} />
            <RowText name={p.name} note={p.rank === null ? "Ran out of rolls" : p.rank === 1 && winner === null ? "Level at the top" : PLACE[p.rank - 1]} />
            <Chip value={p.score} unit={p.rank === null ? "picked" : UNIT[match.game][p.score === "1" ? 0 : 1]} strong={p.side === winner} />
          </li>
        ))}
      </ol>
      {match.game === "draft" ? (
        <DraftDetails duel={match.session} order={players.map((p) => p.side)} />
      ) : match.game === "trumps" ? (
        <Rounds match={match.session} />
      ) : (
        <GridDetails match={match.session} />
      )}
    </Screen>
  );
}

const Section = ({ title, children, className }: { title: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cn("mt-10", className)}>
    <h2 className="mb-2 text-xl">{title}</h2>
    {children}
  </section>
);

function DraftDetails({ duel, order }: { duel: DuelSession; order: number[] }) {
  const { scores } = useMemo(() => duelResult(duel), [duel]);
  return (
    <>
      <div className="lg:grid lg:grid-cols-2 lg:gap-x-12">
        {order.map((side) => {
          const { strength, complete } = scores[side];
          return (
            <Section key={side} title={<span className="flex items-center gap-2.5"><SideDot side={side} /> {duel.sides[side].name}&apos;s XI</span>}>
              {complete && (
                <p className="text-sm text-quiet">
                  Batting {displayRating(strength.batting)}, bowling {displayRating(strength.bowling)}, balance {strength.allRound}
                </p>
              )}
              <XiList draft={duel.sides[side].draft} hideRatings={false} />
            </Section>
          );
        })}
      </div>
      <Section title="Every pick, in order">
        <ol className="lg:columns-2 lg:gap-x-12">
          {duel.turns.map((t, i) => {
            const { rolls, selections } = duel.sides[t.side].draft;
            const picked = selections.find((s) => s.rollIndex === t.rollIndex);
            return (
              <li key={i} className="flex break-inside-avoid items-baseline gap-3 py-1.5">
                <span className="tnum w-6 shrink-0 text-right text-sm text-quiet">{i + 1}</span>
                <SideDot side={t.side} />
                <span className="min-w-0">
                  <span className="font-medium">{picked ? displayName(picked.player.player) : "Skipped"}</span>{" "}
                  <span className="text-sm text-quiet">{duel.sides[t.side].name}, from {rollLabel(rolls[t.rollIndex])}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </Section>
    </>
  );
}

function Rounds({ match }: { match: TrumpSession }) {
  return (
    <Section title="Round by round">
      <ol className="divide-y divide-line">
        {match.rounds.map((r, i) => {
          const stat = trumpStat(r.stat!);
          return (
            <li key={i} className="py-3">
              <p className="text-sm text-quiet">
                {r.stage > 0 ? "Super Over" : `Round ${i + 1}`}: {match.names[r.caller]} called {stat.label.toLowerCase()}{r.winner === null && ", level"}
              </p>
              <ul className="mt-1 space-y-0.5">
                {r.players.map((p, j) => (
                  <li key={p} className="flex items-baseline gap-2.5">
                    <SideDot side={p} />
                    <span className={cn("min-w-0 flex-1 truncate", r.winner === p && "font-semibold")}>
                      {r.cards[j].name}{r.winner === p && <span className="sr-only"> (won by {match.names[p]})</span>}
                    </span>
                    <span className={cn("tnum", r.winner === p ? "font-semibold" : "text-quiet")}>{statText(stat, r.cards[j])}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

function GridDetails({ match }: { match: NoughtsSession }) {
  const { set } = useCardSet(match.format);
  const players = useMemo(() => (set ? groupPlayers(set.cards) : null), [set]);
  return (
    <>
      <div className="mt-6"><Grid match={match} /></div>
      {players && (
        <Section title="Who you could have named">
          <ul className="sm:grid sm:grid-cols-3 sm:gap-x-8">
            {match.cells.map((_, cell) => {
              const all = answersFor(match, cell, players);
              const [a, b] = cellCriteria(match, cell);
              return (
                <li key={cell} className="py-2.5">
                  <p className="text-sm text-quiet">{a.label} and {b.label}</p>
                  <p>{all.slice(0, 3).map((p) => p.name).join(", ")}{all.length > 3 && <span className="tnum text-quiet"> and {all.length - 3} more</span>}</p>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </>
  );
}
