"use client";

import { Repeat, Swords, Trophy } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { OverseasBadge } from "@/components/player/player-bits";
import { RatingBar } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { formatOf } from "@/domain/config/formats";
import { POSITIONS } from "@/domain/config/game-config";
import { duelResult, type DuelResult, type DuelSession, type DuelSideScore, type SideIndex } from "@/domain/duel/duel";
import { displayRating, scaleRating } from "@/domain/rating/display";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName, recordLabel, rollLabel } from "@/domain/types";
import { cn } from "@/lib/utils";
import { sideTone } from "./side-tone";

/**
 * Average player rating on the display scale. Averaging first and scaling second keeps
 * it in the same order as the rating totals that actually break a tie.
 */
const tieBreakScore = (score: DuelSideScore) => scaleRating(score.ratingSum / POSITIONS.length).toFixed(2);

const listNames = (names: string[]) => `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

function headline(duel: DuelSession, r: DuelResult): { title: string; detail: string } {
  const o = r.outcome;
  const name = (s: SideIndex) => duel.sides[s].name;
  const many = duel.sides.length > 2;
  if (o.kind === "no-result")
    return { title: "No result", detail: `${many ? "No team" : "Neither side"} completed an XI before running out of rolls.` };
  if (o.kind === "draw")
    return {
      title: "It's a draw",
      detail: `${many ? `${listNames(o.sides.map(name))} finish level at the top: identical` : "Identical"} team ratings and identical player-rating totals.`,
    };
  const runnerUp = r.standings[1].side;
  const [won, lost] = [r.scores[o.winner], r.scores[runnerUp]];
  if (o.by === "forfeit")
    return {
      title: `${name(o.winner)} wins`,
      detail: `${many ? "Every other team" : name(runnerUp)} ran out of rolls before completing an XI.`,
    };
  if (o.by === "tiebreak")
    return {
      title: `${name(o.winner)} wins on the tie-break`,
      detail: `${many ? `${name(runnerUp)} was level` : "Team ratings were level"} at ${displayRating(won.strength.overall)}, so the average player rating decides it: ${tieBreakScore(won)}–${tieBreakScore(lost)}.`,
    };
  const [high, low] = [displayRating(won.strength.overall), displayRating(lost.strength.overall)];
  return {
    title: `${name(o.winner)} wins`,
    detail: `Team rating ${high}–${low}, ${high - low} ${high - low === 1 ? "point" : "points"} ahead of ${name(runnerUp)}.`,
  };
}

export function DuelResultView({ duel, onRematch, onNew }: { duel: DuelSession; onRematch: () => void; onNew: () => void }) {
  const result = useMemo(() => duelResult(duel), [duel]);
  const { title, detail } = headline(duel, result);
  const format = formatOf(duel);
  const winner = result.outcome.kind === "win" ? result.outcome.winner : null;

  return (
    <div className="space-y-5">
      <section
        className={cn("surface flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6", winner !== null && sideTone(winner).ring)}
        aria-live="polite"
      >
        <div className="flex items-start gap-4">
          <Trophy className={cn("mt-1 size-8 shrink-0", winner !== null ? sideTone(winner).text : "text-muted-foreground")} aria-hidden="true" />
          <div>
            <p className="eyebrow mb-1">Final result · {format.label}</p>
            <h2 className="font-heading text-2xl font-extrabold sm:text-3xl">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onRematch}>
            <Repeat /> Rematch
          </Button>
          <Button variant="outline" onClick={onNew}>
            <Swords /> New match
          </Button>
        </div>
      </section>

      {duel.sides.length > 2 && <Standings duel={duel} result={result} />}

      <div className={cn("grid grid-cols-1 gap-5 lg:grid-cols-2", duel.sides.length > 2 && "xl:grid-cols-3")}>
        {/* Two teams keep their usual sides; a bigger field is listed best first, like the standings. */}
        {(duel.sides.length > 2 ? result.standings.map((s) => s.side) : [0, 1]).map((s) => (
          <SideXI key={s} duel={duel} side={s} result={result} won={winner === s} />
        ))}
      </div>

      <PickLog duel={duel} />

      <p className="px-1 text-xs text-muted-foreground">
        Team rating = 45% batting (best seven) + 45% bowling (best five) + 10% balance, built from each player&apos;s real{" "}
        {format.hasSeasons
          ? "season statistics relative to that season's league average. An average IPL side is about 70."
          : `${format.careerLabel} relative to the average in the years they played.`} If team ratings are
        level, the tie-break score (the average player rating) decides.{" "}
        <Link href="/data#rating" className="underline underline-offset-2 hover:text-foreground">
          How ratings work
        </Link>
        . {duel.sides.length > 2 ? "In a rematch, whoever picked first now picks last." : "The rematch swaps who picks first."}
      </p>
    </div>
  );
}

/** Final team scores, best first. */
function Standings({ duel, result }: { duel: DuelSession; result: DuelResult }) {
  // The tie-break only matters, and only shows, when two complete XIs have the same team rating.
  const ratings = result.scores.filter((s) => s.complete).map((s) => s.strength.overall);
  const showTieBreak = new Set(ratings).size < ratings.length;
  return (
    <section aria-labelledby="standings-h" className="surface p-4 sm:p-5">
      <h3 id="standings-h" className="mb-3 font-heading text-sm font-bold">Final standings</h3>
      <table className="tnum w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="w-8 pb-2 text-left font-normal"><span className="sr-only">Rank</span></th>
            <th scope="col" className="pb-2 pl-3 text-left font-normal">Team</th>
            <th scope="col" className="pb-2 pl-3 text-right font-normal max-sm:hidden">Batting</th>
            <th scope="col" className="pb-2 pl-3 text-right font-normal max-sm:hidden">Bowling</th>
            <th scope="col" className="pb-2 pl-3 text-right font-normal max-sm:hidden">Balance</th>
            {showTieBreak && <th scope="col" className="pb-2 pl-3 text-right font-normal whitespace-nowrap">Tie-break</th>}
            <th scope="col" className="pr-1 pb-2 pl-3 text-right font-normal whitespace-nowrap">Team rating</th>
          </tr>
        </thead>
        <tbody>
          {result.standings.map(({ side, rank }) => {
            const { name, draft } = duel.sides[side];
            const score = result.scores[side];
            const tone = sideTone(side);
            const show = (value: React.ReactNode) => (score.complete ? value : "—");
            return (
              <tr key={side} className={cn("border-t border-border", rank === 1 && tone.soft)}>
                <td className="py-2.5 pl-2 font-heading font-bold text-muted-foreground">{rank ?? "—"}</td>
                <th scope="row" className="w-full max-w-0 py-2.5 pl-3 text-left font-normal">
                  <span className={cn("block truncate font-heading font-bold", tone.text)}>{name}</span>
                  {!score.complete && (
                    <span className="block text-xs text-muted-foreground">
                      Out of rolls at {draft.selections.length}/{POSITIONS.length}
                    </span>
                  )}
                </th>
                <td className="py-2.5 pl-3 text-right max-sm:hidden">{show(displayRating(score.strength.batting))}</td>
                <td className="py-2.5 pl-3 text-right max-sm:hidden">{show(displayRating(score.strength.bowling))}</td>
                <td className="py-2.5 pl-3 text-right max-sm:hidden">{show(score.strength.allRound)}</td>
                {showTieBreak && <td className="py-2.5 pl-3 text-right text-muted-foreground">{show(tieBreakScore(score))}</td>}
                <td className="py-2.5 pr-1 pl-3 text-right font-heading text-xl font-extrabold">
                  {show(displayRating(score.strength.overall))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function SideXI({ duel, side, result, won }: { duel: DuelSession; side: SideIndex; result: DuelResult; won: boolean }) {
  const { name, draft } = duel.sides[side];
  const score = result.scores[side];
  const tone = sideTone(side);
  const ordered = [...draft.selections].sort(
    (a, b) =>
      (POSITIONS.find((p) => p.id === a.positionId)?.battingOrder ?? 99) - (POSITIONS.find((p) => p.id === b.positionId)?.battingOrder ?? 99),
  );
  return (
    <section className={cn("surface p-4 sm:p-5", won && tone.ring)} aria-label={`${name}'s XI`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={cn("truncate font-heading text-lg font-bold", tone.text)}>{name}</h3>
          <p className="text-xs text-muted-foreground">{score.complete ? "Complete XI" : `Incomplete: ${draft.selections.length}/${POSITIONS.length}`}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="eyebrow whitespace-nowrap">Team rating</p>
          <p className={cn("tnum font-heading text-4xl font-extrabold", won ? tone.text : "text-foreground")}>
            {score.complete ? displayRating(score.strength.overall) : "—"}
          </p>
        </div>
      </div>
      {score.complete && (
        <div className="mb-4 space-y-1.5">
          <RatingBar label="Batting" value={displayRating(score.strength.batting)} fill={tone.dot} />
          <RatingBar label="Bowling" value={displayRating(score.strength.bowling)} fill={tone.dot} />
          <RatingBar label="Balance" value={score.strength.allRound} fill={tone.dot} />
        </div>
      )}
      <ol className="divide-y divide-border/60">
        {ordered.map((sel, i) => {
          const pos = POSITIONS.find((p) => p.id === sel.positionId)!;
          return (
            <li key={sel.positionId} className="flex items-center gap-3 py-2 text-sm">
              <span className="tnum w-4 shrink-0 text-xs text-muted-foreground">{i + 1}</span>
              <span className="w-11 shrink-0 text-[0.65rem] font-semibold tracking-wider text-muted-foreground">{pos.short}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate font-semibold">{displayName(sel.player.player)}</p>
                  <OverseasBadge sp={sel.player} compact />
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {recordLabel(sel.player.season)}
                </p>
              </div>
              <span className="tnum shrink-0 font-heading font-bold" title="Player rating">
                {displayRating(rateSeasonPlayer(sel.player).overall)}
              </span>
            </li>
          );
        })}
      </ol>
      {score.complete && (
        <p className="mt-3 text-right text-xs text-muted-foreground">
          Tie-break score <span className="tnum font-semibold text-foreground">{tieBreakScore(score)}</span>
        </p>
      )}
    </section>
  );
}

function PickLog({ duel }: { duel: DuelSession }) {
  return (
    <details className="surface p-4 sm:p-5">
      <summary className="cursor-pointer font-heading text-sm font-bold">Draft log · {duel.turns.length} turns</summary>
      <ol className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 text-sm md:grid-cols-2 md:gap-y-1.5">
        {duel.turns.map((t, i) => {
          const draft = duel.sides[t.side].draft;
          const roll = draft.rolls[t.rollIndex];
          const sel = draft.selections.find((s) => s.rollIndex === t.rollIndex);
          return (
            <li key={i} className="flex items-baseline gap-2">
              <span className="tnum w-6 shrink-0 text-xs text-muted-foreground">{i + 1}.</span>
              <span className={cn("w-20 shrink-0 truncate text-xs font-semibold sm:w-24", sideTone(t.side).text)}>
                {duel.sides[t.side].name}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("truncate", !sel && "text-muted-foreground")}>{sel ? displayName(sel.player.player) : "Skipped"}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {sel && `${POSITIONS.find((p) => p.id === sel.positionId)?.short} · `}
                  {rollLabel(roll)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
