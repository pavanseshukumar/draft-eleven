"use client";

import { formatOf } from "@/domain/config/formats";
import { POSITIONS } from "@/domain/config/game-config";
import { overseasCount, rerollsRemaining, rollsRemaining } from "@/domain/draft/draft";
import { activeSide, pickNumber, upcomingTurns, type DuelSession, type SideIndex } from "@/domain/duel/duel";
import { RatingDelta } from "@/components/shared/stat";
import { ratingProgression } from "@/domain/rating/rating";
import { cn } from "@/lib/utils";
import { sideTone } from "./side-tone";

/** Phones get at most three cards in a row, so six teams take two short rows. */
const GRID: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
  5: "grid-cols-3 lg:grid-cols-5",
  6: "grid-cols-3 lg:grid-cols-6",
};

export function DuelScoreboard({ duel }: { duel: DuelSession }) {
  const onClock = activeSide(duel);
  const upcoming = upcomingTurns(duel, 8);

  return (
    <section aria-label="Scoreboard" className="mb-4 space-y-3 sm:mb-5">
      <div className={cn("grid gap-2 sm:gap-3", GRID[duel.sides.length])}>
        {duel.sides.map((_, i) => (
          <SideCard key={i} duel={duel} side={i} active={onClock === i} />
        ))}
      </div>
      {upcoming.length > 0 && (
        <div className="flex items-center gap-3 overflow-x-auto px-1 text-xs">
          <span className="eyebrow shrink-0">Up next</span>
          <ol className="flex gap-1.5" aria-label="Upcoming picks">
            {upcoming.map((side, i) => (
              <li
                key={i}
                className={cn(
                  "shrink-0 rounded border px-2 py-0.5 font-semibold whitespace-nowrap",
                  sideTone(side).ring,
                  sideTone(side).text,
                  i === 0 ? sideTone(side).soft : "opacity-70",
                )}
              >
                <span className="tnum mr-1 text-muted-foreground">#{pickNumber(duel) + i}</span>
                {duel.sides[side].name}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function SideCard({ duel, side, active }: { duel: DuelSession; side: SideIndex; active: boolean }) {
  const { name, draft } = duel.sides[side];
  const tone = sideTone(side);
  const { maxOverseas } = formatOf(duel);
  /** With three or more teams the cards are narrow, so they keep to the essentials. */
  const compact = duel.sides.length > 2;
  const latest = ratingProgression(draft.selections.map((s) => s.player)).at(-1);
  const status =
    draft.status === "complete" ? "XI complete" : draft.status === "exhausted" ? "Out of rolls" : active ? "On the clock" : "Waiting";
  const picks = (
    <p className={cn("tnum shrink-0 font-heading font-extrabold", compact ? "text-base" : "text-xl sm:text-2xl")}>
      {draft.selections.length}
      <span className={cn("font-semibold text-muted-foreground", compact ? "text-xs" : "text-base")}>/{POSITIONS.length}</span>
    </p>
  );
  return (
    <div
      className={cn(
        "surface relative min-w-0 overflow-hidden transition-colors",
        compact ? "p-2.5 sm:p-3" : "p-3 sm:p-4",
        active && [tone.ring, tone.soft],
      )}
      aria-current={active ? "step" : undefined}
    >
      {active && <span className={cn("absolute inset-y-0 left-0 w-1", tone.dot)} aria-hidden="true" />}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className={cn("truncate font-heading font-bold", compact ? "text-sm" : "text-base sm:text-lg", tone.text)}>{name}</p>
          <p className={cn("truncate text-xs", active ? "font-semibold text-foreground" : "text-muted-foreground")}>{status}</p>
        </div>
        {!compact && picks}
      </div>
      {compact ? (
        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2">
          {picks}
          {!duel.hideRatings && (
            <p className="tnum flex items-baseline gap-1 text-sm font-semibold">
              <span className="sr-only">Rating</span>
              {latest ? latest.rating : "—"}
              {latest && <RatingDelta delta={latest.delta} />}
            </p>
          )}
        </div>
      ) : (
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs sm:mt-3">
          {!duel.hideRatings && (
            <div>
              <dt className="text-muted-foreground">Rating</dt>
              <dd className="tnum flex items-baseline gap-1.5 font-semibold">
                {latest ? latest.rating : "—"}
                {latest && <RatingDelta delta={latest.delta} />}
              </dd>
            </div>
          )}
          {maxOverseas !== null && (
            <div className="max-sm:hidden">
              <dt className="text-muted-foreground">Overseas</dt>
              <dd className="tnum font-semibold">
                {overseasCount(draft)}/{maxOverseas}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-muted-foreground">Rolls left</dt>
            <dd className="tnum font-semibold">{rollsRemaining(draft)}</dd>
          </div>
          <div className="max-sm:hidden">
            <dt className="text-muted-foreground">Rerolls left</dt>
            <dd className="tnum font-semibold">{rerollsRemaining(draft)}</dd>
          </div>
          <div className="max-sm:hidden">
            <dt className="text-muted-foreground">Skips</dt>
            <dd className="tnum font-semibold">{draft.rolls.filter((r) => r.resolution?.type === "skipped").length}</dd>
          </div>
        </dl>
      )}
      <div className={cn("h-1 overflow-hidden rounded-full bg-secondary", compact ? "mt-2" : "mt-3")}>
        <div
          className={cn("h-full rounded-full transition-all duration-500", tone.dot)}
          style={{ width: `${(draft.selections.length / POSITIONS.length) * 100}%` }}
        />
      </div>
    </div>
  );
}
