"use client";

import { useMemo, useState } from "react";
import { Bar, TileSkeletons } from "@/components/layout/screen";
import { isMine, Notice, Table, turnTitle, type Seat } from "@/components/play/table";
import { Ball } from "@/components/ui/ball";
import { Button } from "@/components/ui/button";
import { SideDot } from "@/components/ui/row";
import { Sheet } from "@/components/ui/sheet";
import { SideTint } from "@/components/ui/side-colors";
import { formatOf } from "@/domain/config/formats";
import { POSITIONS, positionName } from "@/domain/config/game-config";
import { pendingRoll, rerollsRemaining, rollsRemaining, type PoolEntry } from "@/domain/draft/draft";
import { activeSide, duelCanSkip, duelEvaluate, upcomingTurns, type DuelSession } from "@/domain/duel/duel";
import { displayName, type RollOptions, type SeasonPlayer } from "@/domain/types";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PlayerList } from "./player-list";
import { PlayerSheet } from "./player-sheet";
import { RollHeader, useRollReveal } from "./roll-header";
import { useRollPool } from "./use-roll-pool";
import { BenchGrid, latestRating, XiGrid, XiMeter, xiProgress } from "./xi-list";

/** Names one roll of a match, so it is revealed only once. */
export const rollKey = (duel: DuelSession, side: number) => {
  const roll = pendingRoll(duel.sides[side].draft);
  return roll && `${duel.id}:${side}:${roll.index}`;
};

export function DraftTable({
  duel,
  options,
  seat,
  animateKey,
  rolling = false,
  lastPick,
  onRoll,
  onReroll,
  onPick,
  onSkip,
}: {
  duel: DuelSession;
  options: RollOptions;
  seat: Seat;
  /** The `rollKey` to reveal with an animation. Any other roll is shown at once. */
  animateKey: string | null;
  /** This device has asked for a roll and is waiting to hear what it is. */
  rolling?: boolean;
  /** What happened on the turn before. */
  lastPick: React.ReactNode;
  onRoll: () => void;
  onReroll: () => void;
  /** Resolves to true when the pick was accepted. */
  onPick: (entry: PoolEntry, positionId: string) => Promise<boolean>;
  onSkip: (entries: PoolEntry[]) => void;
}) {
  // In progress: a side is always on the clock.
  const s = activeSide(duel)!;
  const { name, draft } = duel.sides[s];
  const mine = isMine(seat, s);
  /** The side whose XI this device follows. */
  const home = seat.viewer ?? s;
  const format = formatOf(duel);
  const hideRatings = duel.hideRatings ?? false;

  const [teamsOpen, setTeamsOpen] = useState(false);
  const [opened, setOpened] = useState<{ key: string; entry: PoolEntry } | null>(null);
  const [justPicked, setJustPicked] = useState<{ side: number; name: string; place: string } | null>(null);
  const roll = pendingRoll(draft);
  const key = rollKey(duel, s);
  const phase = useRollReveal(key, key !== null && key === animateKey, format.hasSeasons, rolling);
  const { pool, error } = useRollPool(mine ? roll : null, format.id);
  const entries = useMemo(() => (roll && pool ? duelEvaluate(duel, pool) : null), [duel, roll, pool]);
  const seasons = useMemo(() => [...new Set(options.teamSeasons.map((t) => t.season))].sort(), [options]);
  const spare = rollsRemaining(draft) - (POSITIONS.length - draft.selections.length);
  const choosing = mine && phase === "done";
  const homeDraft = duel.sides[home].draft;
  const homeRating = hideRatings ? null : latestRating(homeDraft);
  const next = upcomingTurns(duel, 1 + duel.sides.length).slice(1);

  const players = error ? (
    <Notice>{error} Check your connection, then reroll or reload the page.</Notice>
  ) : !entries ? (
    <TileSkeletons />
  ) : (
    <>
      {duelCanSkip(duel, entries).ok && (
        <Notice>
          <p className="font-semibold">Nobody here fits your open places</p>
          <p className="mt-0.5">Skipping passes the turn and uses one of your {pluralize(rollsRemaining(draft), "roll")} left.{rerollsRemaining(draft) > 0 && " A reroll keeps your turn."}</p>
          <Button className="mt-3" disabled={seat.busy} onClick={() => onSkip(entries)}>Skip this turn</Button>
        </Notice>
      )}
      <PlayerList key={key} entries={entries} hideRatings={hideRatings} onOpen={(entry) => setOpened({ key: key!, entry })} />
    </>
  );

  return (
    <Table
      game="draft"
      side={s}
      // Your own name would not fit beside the clock and the pause button on a small phone.
      title={seat.viewer === s ? "Your turn" : turnTitle(seat, s, name)}
      seat={seat}
      header={
        <RollHeader
          roll={roll}
          phase={phase}
          format={format}
          franchises={options.franchises}
          seasons={seasons}
          watching={mine ? null : name}
          rerolls={rerollsRemaining(draft)}
          lowOnRolls={spare <= 5 ? `${pluralize(rollsRemaining(draft), "roll")} left for ${pluralize(POSITIONS.length - draft.selections.length, "place")}.` : null}
          busy={seat.busy}
          onRoll={onRoll}
          onReroll={onReroll}
        />
      }
      bar={
        <Bar>
          <button type="button" className="block w-full rounded-3xl px-5 pt-3.5 pb-4 text-base font-semibold focus-visible:outline-offset-4" onClick={() => setTeamsOpen(true)}>
            <span className="mb-2.5 flex justify-between gap-3">
              <span>{homeDraft.selections.length} of {POSITIONS.length} picked</span>
              <span>{homeRating === null ? "See every XI" : `Rating ${homeRating}`}</span>
            </span>
            <XiMeter draft={homeDraft} />
            {homeRating !== null && <span className="sr-only">See every XI</span>}
          </button>
        </Bar>
      }
    >
      {/* Each view fades in over the last. Waiting is one view, however long it takes. */}
      <div key={choosing ? (entries || error ? key : "wait") : mine && phase !== "idle" ? "wait" : `xi ${s}`} className="animate-appear">
      {choosing ? (
        players
      ) : mine && phase !== "idle" ? (
        <TileSkeletons />
      ) : (
        <div className="lg:grid lg:grid-cols-[1fr_18rem] lg:gap-12">
          <section>
            {lastPick && <p className="text-sm" aria-live="polite">{lastPick}</p>}
            <h2 className="mt-2 mb-2 text-lg">{seat.viewer === home ? "Your XI" : `${duel.sides[home].name}'s XI`}</h2>
            <XiGrid
              draft={homeDraft}
              hideRatings={hideRatings}
              last={next[0] !== undefined && <span className="flex min-w-0 items-center gap-2 text-sm"><SideDot side={next[0]} /> <span className="truncate">Next: {duel.sides[next[0]].name}</span></span>}
            />
          </section>
          <section className="max-lg:hidden">
            <h2 className="mt-2 mb-3 text-lg">After this turn</h2>
            <ol className="space-y-2.5">
              {next.map((side, i) => (
                <li key={i} className="flex items-center gap-2.5"><SideDot side={side} /> <span className="truncate">{duel.sides[side].name}</span></li>
              ))}
            </ol>
          </section>
        </div>
      )}
      </div>

      {/* So the last player can be scrolled clear of the reactions button. */}
      {seat.viewer !== undefined && <div className="h-14" />}

      <PlayerSheet
        // The turn can pass while this is open, when the clock runs out.
        entry={choosing && opened?.key === key ? opened.entry : null}
        side={s}
        clock={seat.clock}
        team={draft.selections.map((x) => x.player)}
        busy={seat.busy}
        hideRatings={hideRatings}
        onPick={async (entry, positionId) => {
          const place = POSITIONS.find((p) => p.id === positionId)!;
          setJustPicked({ side: s, name: displayName(entry.sp.player), place: positionName(place).toLowerCase() });
          window.scrollTo({ top: 0 });
          if (await onPick(entry, positionId)) setOpened(null);
          else setJustPicked(null);
        }}
        onClose={() => setOpened(null)}
      />
      {justPicked && (
        // Taps pass through, and the turn and clock stay in view above it.
        <SideTint side={justPicked.side}>
        <div
          aria-hidden="true"
          onAnimationEnd={(e) => e.target === e.currentTarget && setJustPicked(null)}
          className="pointer-events-none fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] bottom-0 z-[45] flex animate-picked flex-col items-center justify-center bg-white p-6 text-center text-ink"
        >
          <Ball className="size-20" />
          <span className="mt-6 max-w-full text-2xl font-semibold wrap-anywhere">{justPicked.name}</span>
          <span className="mt-1 text-quiet">Picked as {justPicked.place}</span>
        </div>
        </SideTint>
      )}
      {teamsOpen && <TeamsSheet clock={seat.clock} duel={duel} first={home} entries={choosing ? entries : null} onClose={() => setTeamsOpen(false)} />}
    </Table>
  );
}

/** Every XI, one at a time. */
export function TeamsSheet({ duel, first, entries, clock, left, bench, onClose }: { /** The rest of an auction squad. */ bench?: (side: number) => SeasonPlayer[]; /** What a side has left to spend. Rolls, unless told otherwise. */ left?: (side: number) => string; clock?: React.ReactNode; duel: DuelSession; first: number; entries: PoolEntry[] | null; onClose: () => void }) {
  const [side, setSide] = useState(first);
  const { name, draft } = duel.sides[side];
  const rating = duel.hideRatings ? null : latestRating(draft);
  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      side={side}
      clock={clock}
      title={`${name}'s XI`}
      description={`${xiProgress(draft)}.${rating === null ? "" : ` Team rating ${rating}.`} ${left ? left(side) : `${pluralize(rollsRemaining(draft), "roll")} left.`}`}
    >
      <div role="group" aria-label="Whose XI" className="sticky top-0 z-10 -mx-6 flex gap-1.5 overflow-x-auto bg-white px-6 pt-1 pb-3 [scrollbar-width:none]">
        {duel.sides.map((t, i) => (
          <SideTint key={i} side={i}>
          <button
            type="button"
            aria-pressed={i === side}
            onClick={() => setSide(i)}
            className={cn("h-11 shrink-0 rounded-full px-4 text-sm font-medium", i === side ? "bg-ink text-white" : "bg-tint text-ink")}
          >
            {t.name}
          </button>
          </SideTint>
        ))}
      </div>
      <XiGrid draft={draft} entries={side === activeSide(duel) ? entries : null} hideRatings={duel.hideRatings ?? false} />
      {bench && bench(side).length > 0 && <BenchGrid players={bench(side)} size={0} />}
    </Sheet>
  );
}
