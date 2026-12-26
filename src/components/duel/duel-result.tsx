"use client";

import { Repeat, Swords, Trophy } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { OverseasBadge } from "@/components/player/player-bits";
import { RatingBar } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { POSITIONS } from "@/domain/config/game-config";
import { duelResult, type DuelResult, type DuelSession, type DuelSideScore, type SideIndex } from "@/domain/duel/duel";
import { displayRating, scaleRating } from "@/domain/rating/display";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName } from "@/domain/types";
import { cn } from "@/lib/utils";
import { SIDE_TONE } from "./side-tone";

/**
 * Average player rating on the display scale. Averaging first and scaling second keeps
 * it in the same order as the rating totals that actually break a tie.
 */
const tieBreakScore = (score: DuelSideScore) => scaleRating(score.ratingSum / POSITIONS.length).toFixed(2);

function headline(duel: DuelSession, r: DuelResult): { title: string; detail: string } {
  const o = r.outcome;
  const name = (s: SideIndex) => duel.sides[s].name;
  if (o.kind === "no-result") return { title: "No result", detail: "Neither side completed an XI before running out of rolls." };
  if (o.kind === "draw")
    return { title: "It's a draw", detail: "Identical team ratings and identical player-rating totals. Nothing between you." };
  const loser = (1 - o.winner) as SideIndex;
  const [won, lost] = [r.scores[o.winner], r.scores[loser]];
  if (o.by === "forfeit") return { title: `${name(o.winner)} wins`, detail: `${name(loser)} ran out of rolls before completing an XI.` };
  if (o.by === "tiebreak")
    return {
      title: `${name(o.winner)} wins on the tie-break`,
      detail: `Team ratings were level at ${displayRating(won.strength.overall)}, so the average player rating decides it: ${tieBreakScore(won)}–${tieBreakScore(lost)}.`,
    };
  const [high, low] = [displayRating(won.strength.overall), displayRating(lost.strength.overall)];
  return {
    title: `${name(o.winner)} wins`,
    detail: `Team rating ${high}–${low}, a margin of ${high - low} ${high - low === 1 ? "point" : "points"}.`,
  };
}

export function DuelResultView({ duel, onRematch, onNew }: { duel: DuelSession; onRematch: () => void; onNew: () => void }) {
  const result = useMemo(() => duelResult(duel), [duel]);
  const { title, detail } = headline(duel, result);
  const winner = result.outcome.kind === "win" ? result.outcome.winner : null;

  return (
    <div className="space-y-5">
      <section
        className={cn("surface flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6", winner !== null && SIDE_TONE[winner].ring)}
        aria-live="polite"
      >
        <div className="flex items-start gap-4">
          <Trophy className={cn("mt-1 size-8 shrink-0", winner !== null ? SIDE_TONE[winner].text : "text-muted-foreground")} aria-hidden="true" />
          <div>
            <p className="eyebrow mb-1">Final result</p>
            <h2 className="font-heading text-2xl font-extrabold sm:text-3xl">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onRematch}>
            <Repeat /> Rematch
          </Button>
          <Button variant="outline" onClick={onNew}>
            <Swords /> New players
          </Button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {([0, 1] as const).map((s) => (
          <SideXI key={s} duel={duel} side={s} result={result} won={winner === s} />
        ))}
      </div>

      <PickLog duel={duel} />

      <p className="px-1 text-xs text-muted-foreground">
        Team rating = 45% batting (best seven) + 45% bowling (best five) + 10% balance, built from each player&apos;s real
        season statistics relative to that season&apos;s league average. An average IPL side is about 70. If team ratings are
        level, the tie-break score (the average player rating) decides.{" "}
        <Link href="/data#rating" className="underline underline-offset-2 hover:text-foreground">
          How ratings work
        </Link>
        . The rematch swaps who picks first.
      </p>
    </div>
  );
}

function SideXI({ duel, side, result, won }: { duel: DuelSession; side: SideIndex; result: DuelResult; won: boolean }) {
  const { name, draft } = duel.sides[side];
  const score = result.scores[side];
  const tone = SIDE_TONE[side];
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
          <p className={cn("tnum font-heading text-4xl font-extrabold", won ? tone.text : "text-foreground")}>{displayRating(score.strength.overall)}</p>
        </div>
      </div>
      <div className="mb-4 space-y-1.5">
        <RatingBar label="Batting" value={displayRating(score.strength.batting)} tone={tone.bar} />
        <RatingBar label="Bowling" value={displayRating(score.strength.bowling)} tone={tone.bar} />
        <RatingBar label="Balance" value={score.strength.allRound} tone={tone.bar} />
      </div>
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
                  <OverseasBadge player={sel.player.player} compact />
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {sel.player.season.teamName} {sel.player.season.season}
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
              <span className={cn("w-20 shrink-0 truncate text-xs font-semibold sm:w-24", SIDE_TONE[t.side].text)}>
                {duel.sides[t.side].name}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("truncate", !sel && "text-muted-foreground")}>{sel ? displayName(sel.player.player) : "Skipped"}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {sel && `${POSITIONS.find((p) => p.id === sel.positionId)?.short} · `}
                  {roll.teamName} {roll.season}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
