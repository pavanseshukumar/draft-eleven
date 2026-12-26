"use client";

import { POSITIONS, RULES } from "@/domain/config/game-config";
import { overseasCount, rerollsRemaining, rollsRemaining } from "@/domain/draft/draft";
import { activeSide, pickNumber, upcomingTurns, type DuelSession, type SideIndex } from "@/domain/duel/duel";
import { RatingDelta } from "@/components/shared/stat";
import { ratingProgression } from "@/domain/rating/rating";
import { cn } from "@/lib/utils";
import { SIDE_TONE } from "./side-tone";

export function DuelScoreboard({ duel }: { duel: DuelSession }) {
  const onClock = activeSide(duel);
  const upcoming = upcomingTurns(duel, 8);

  return (
    <section aria-label="Scoreboard" className="mb-4 space-y-3 sm:mb-5">
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {([0, 1] as const).map((i) => (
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
                  SIDE_TONE[side].ring,
                  SIDE_TONE[side].text,
                  i === 0 ? SIDE_TONE[side].soft : "opacity-70",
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
  const tone = SIDE_TONE[side];
  const latest = ratingProgression(draft.selections.map((s) => s.player)).at(-1);
  const status =
    draft.status === "complete" ? "XI complete" : draft.status === "exhausted" ? "Out of rolls" : active ? "On the clock" : "Waiting";
  return (
    <div
      className={cn("surface relative min-w-0 overflow-hidden p-3 transition-colors sm:p-4", active && [tone.ring, tone.soft])}
      aria-current={active ? "step" : undefined}
    >
      {active && <span className={cn("absolute inset-y-0 left-0 w-1", tone.dot)} aria-hidden="true" />}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className={cn("truncate font-heading text-base font-bold sm:text-lg", tone.text)}>{name}</p>
          <p className={cn("text-xs", active ? "font-semibold text-foreground" : "text-muted-foreground")}>{status}</p>
        </div>
        <p className="tnum shrink-0 font-heading text-xl font-extrabold sm:text-2xl">
          {draft.selections.length}
          <span className="text-base font-semibold text-muted-foreground">/{POSITIONS.length}</span>
        </p>
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs sm:mt-3">
        <div>
          <dt className="text-muted-foreground">Rating</dt>
          <dd className="tnum flex items-baseline gap-1.5 font-semibold">
            {latest ? latest.rating : "—"}
            {latest && <RatingDelta delta={latest.delta} />}
          </dd>
        </div>
        <div className="max-sm:hidden">
          <dt className="text-muted-foreground">Overseas</dt>
          <dd className="tnum font-semibold">
            {overseasCount(draft)}/{RULES.maxOverseas}
          </dd>
        </div>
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
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-secondary">
        <div
          className={cn("h-full rounded-full transition-all duration-500", tone.dot)}
          style={{ width: `${(draft.selections.length / POSITIONS.length) * 100}%` }}
        />
      </div>
    </div>
  );
}
