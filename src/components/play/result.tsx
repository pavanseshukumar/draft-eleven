"use client";

import { ListOrdered } from "lucide-react";
import { useMemo, useState } from "react";
import { crores } from "@/components/auction/auction-table";
import { bestAtPlace, XiColumn } from "@/components/draft/xi-list";
import { ReactButton } from "@/components/party/react-button";
import { Screen, Wordmark } from "@/components/layout/screen";
import { Grid } from "@/components/noughts/grid";
import { statText } from "@/components/trumps/trump-table";
import { Chip, ROW, RowText, SideDot, SideMark } from "@/components/ui/row";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { SideTint } from "@/components/ui/side-colors";
import { asDuel, type Sale } from "@/domain/auction/auction";
import { groupPlayers } from "@/domain/cards/cards";
import { duelResult, type DuelSession } from "@/domain/duel/duel";
import { gameLabel, isQuiz, summarize, type Match } from "@/domain/match/match";
import { answersFor, cellCriteria, type NoughtsSession } from "@/domain/noughts/noughts";
import { displayRating } from "@/domain/rating/display";
import { statName, tieBreak, trumpStat, type CardMatch } from "@/domain/trumps/trumps";
import { displayName, rollLabel } from "@/domain/types";
import type { WhoSession } from "@/domain/whoami/whoami";
import { cn } from "@/lib/utils";
import { useCardSet } from "./use-card-set";

const UNIT: Record<Match["game"], [one: string, many: string]> = { draft: ["rating", "rating"], auction: ["rating", "rating"], whoami: ["point", "points"], trumps: ["point", "points"], noughts: ["square", "squares"], clash: ["round", "rounds"], jersey: ["point", "points"], ring: ["round", "rounds"] };
const PLACE = ["Winner", "2nd", "3rd", "4th", "5th", "6th"];

/** A finished match, with the winner's colour on top. */
export function Result({ match, viewer = null, actions, note }: { match: Match; /** The side this device played. */ viewer?: number | null; actions: React.ReactNode; note?: React.ReactNode }) {
  const { headline, detail, winner, players } = useMemo(() => summarize(match), [match]);
  return (
    <Screen
      side={winner}
      base={viewer}
      top={
        <>
          <Wordmark />
          <div className="flex min-w-0 items-center gap-3">
            <span className="truncate font-medium">{gameLabel(match.game, match.session.format ?? "ipl")}</span>
            <ReactButton />
          </div>
        </>
      }
      header={
        <>
          <h1 className="text-3xl break-words" aria-live="polite">{headline}</h1>
          <p className="mt-2 max-w-prose text-lg">{detail}</p>
          {/* Always one row: on phones the buttons share the width. */}
          <div className="mt-6 flex gap-1.5 sm:gap-2 max-sm:*:not-only:flex-auto max-sm:*:not-only:px-2 max-[350px]:*:text-sm">{actions}</div>
          {note && <p className="mt-3 text-sm">{note}</p>}
        </>
      }
    >
      <ol>
        {players.map((p) => (
          <li key={p.side} className={ROW}>
            <SideMark side={p.side} name={p.name} />
            <RowText name={p.name} note={p.rank === null ? (match.game === "auction" ? "XI not full" : "Ran out of rolls") : p.rank === 1 && winner === null ? "Level at the top" : PLACE[p.rank - 1]} />
            <Chip value={p.score} unit={p.rank === null ? "picked" : UNIT[match.game][p.score === "1" ? 0 : 1]} strong={p.side === winner} />
          </li>
        ))}
      </ol>
      {match.game === "draft" ? (
        <DraftDetails duel={match.session} order={players.map((p) => p.side)} />
      ) : match.game === "auction" ? (
        <DraftDetails duel={asDuel(match.session)} order={players.map((p) => p.side)} sales={match.session.sales} />
      ) : isQuiz(match) ? (
        <Mysteries match={match.session} />
      ) : match.game === "noughts" ? (
        <GridDetails match={match.session} />
      ) : (
        <Rounds match={match.session} />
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

function DraftDetails({ duel, order, sales }: { duel: DuelSession; order: number[]; /** From an auction. */ sales?: Sale[] }) {
  const { scores } = useMemo(() => duelResult(duel), [duel]);
  const [log, setLog] = useState(false);
  const best = useMemo(() => bestAtPlace(duel.sides.map((s) => s.draft)), [duel]);
  return (
    <>
      <Section
        className="mt-5"
        title={
          <span className="flex items-center justify-between gap-3">
            Side by side
            <Button variant="soft" className="h-11 px-4 text-sm" onClick={() => setLog(true)}><ListOrdered aria-hidden="true" /> {sales ? "Every sale" : "Pick by pick"}</Button>
          </span>
        }
      >
        {/* Two teams share a phone's width. More than that slide sideways. `relative` keeps the hidden labels in here: they would otherwise make the whole page slide. */}
        <div className="relative -mx-6 overflow-x-auto px-6 pb-2 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin]">
          <div className="grid gap-2 sm:gap-4" style={{ gridTemplateColumns: `repeat(${order.length}, minmax(${order.length > 2 ? "9.5rem" : "0"}, 1fr))` }}>
            {order.map((side) => {
              const { strength, complete } = scores[side];
              return (
                <SideTint key={side} side={side}>
                  <section className="min-w-0 text-ink">
                    <h3 className="flex items-center gap-2 text-lg"><SideDot side={side} /> <span className="truncate">{duel.sides[side].name}</span></h3>
                    <dl className="mt-1.5 mb-2.5 text-sm">
                      {complete ? (
                        [["Batting", displayRating(strength.batting)], ["Bowling", displayRating(strength.bowling)], ["Balance", strength.allRound]].map(([label, value]) => (
                          <div key={label} className="flex justify-between gap-2 pr-3"><dt className="text-quiet">{label}</dt><dd className="tnum font-semibold">{value}</dd></div>
                        ))
                      ) : (
                        <div className="min-h-[4.05rem] text-quiet"><dt className="sr-only">Result</dt><dd>{sales ? "The squad couldn't make a full XI." : "Ran out of rolls before the XI was full."}</dd></div>
                      )}
                    </dl>
                    <XiColumn draft={duel.sides[side].draft} best={best} />
                  </section>
                </SideTint>
              );
            })}
          </div>
        </div>
      </Section>
      <Sheet open={log} onOpenChange={setLog} title={sales ? "Every sale" : "Pick by pick"} description={sales ? "Every player who came up, in order." : "Every turn, in the order it was played."}>
        <ol>
          {sales?.map((x, i) => (
            <li key={i} className="flex items-baseline gap-3 py-1.5">
              <span className="tnum w-6 shrink-0 text-right text-sm text-quiet">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{displayName(x.player.player)}</span>
                <span className="flex items-center gap-1.5 text-sm text-quiet">{x.side === null ? "Unsold" : <><SideDot side={x.side} /> {duel.sides[x.side].name}</>}</span>
              </span>
              {x.side !== null && <span className="tnum font-semibold">{crores(x.price)}</span>}
            </li>
          ))}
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
      </Sheet>
    </>
  );
}

function Mysteries({ match }: { match: WhoSession }) {
  return (
    <Section title="Who they were">
      <ol className="divide-y divide-line">
        {match.rounds.map((r, i) => (
          <li key={i} className="flex items-center justify-between gap-4 py-3">
            <span className="min-w-0">
              <span className="block font-semibold">{r.shirt && <span className="tnum mr-1.5">{r.shirt.number}</span>}{r.answer!.name}</span>
              <span className="block text-sm text-quiet">{r.answer!.line}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-sm">
              {r.winner === null ? <span className="text-quiet">Nobody</span> : <><SideDot side={r.winner} /> <span className="max-w-24 truncate">{match.names[r.winner]}</span> <strong className="tnum font-semibold">{r.points}</strong></>}
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Rounds({ match }: { match: CardMatch }) {
  return (
    <Section title="Round by round">
      <ol className="divide-y divide-line">
        {match.rounds.map((r, i) => {
          const stat = trumpStat(r.stat!);
          return (
            <li key={i} className="py-3">
              <p className="text-sm text-quiet">
                {r.stage > 0 ? tieBreak(match) : `Round ${i + 1}`}: {match.names[r.caller]} called {statName(stat)}{r.winner === null && ", level"}
              </p>
              <ul className="mt-1 space-y-0.5">
                {r.players.map((p, j) => (
                  <li key={p} className="flex items-baseline gap-2.5">
                    <SideDot side={p} />
                    <span className={cn("min-w-0 flex-1 truncate", r.winner === p && "font-semibold")}>
                      {r.cards[j]!.name}{r.winner === p && <span className="sr-only"> (won by {match.names[p]})</span>}
                    </span>
                    <span className={cn("tnum", r.winner === p ? "font-semibold" : "text-quiet")}>{statText(stat, r.cards[j]!)}</span>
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
