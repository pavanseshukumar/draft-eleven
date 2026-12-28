"use client";

import { useMemo, useState } from "react";
import { RowSkeletons, Bar } from "@/components/layout/screen";
import { isMine, Notice, Table, turnTitle, type Seat } from "@/components/play/table";
import { Button } from "@/components/ui/button";
import { SideDot } from "@/components/ui/row";
import { Sheet } from "@/components/ui/sheet";
import { formatOf } from "@/domain/config/formats";
import { POSITIONS } from "@/domain/config/game-config";
import { pendingRoll, rerollsRemaining, rollsRemaining, type PoolEntry } from "@/domain/draft/draft";
import { activeSide, duelCanSkip, duelEvaluate, upcomingTurns, type DuelSession } from "@/domain/duel/duel";
import type { RollOptions } from "@/domain/types";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PlayerList } from "./player-list";
import { PlayerSheet } from "./player-sheet";
import { RollHeader, useRollReveal } from "./roll-header";
import { useRollPool } from "./use-roll-pool";
import { latestRating, XiList, XiMeter, xiProgress } from "./xi-list";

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
  const roll = pendingRoll(draft);
  const key = rollKey(duel, s);
  const phase = useRollReveal(key, key !== null && key === animateKey, format.hasSeasons);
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
    <RowSkeletons />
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
      title={turnTitle(seat, s, name)}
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
      {choosing ? (
        players
      ) : (
        <div className="lg:grid lg:grid-cols-[1fr_18rem] lg:gap-12">
          <section>
            {lastPick && <p className="pt-4 text-sm" aria-live="polite">{lastPick}</p>}
            <h2 className="mt-4 mb-1 text-xl">{seat.viewer === home ? "Your XI" : `${duel.sides[home].name}'s XI`}</h2>
            <XiList draft={homeDraft} hideRatings={hideRatings} />
          </section>
          <section className="max-lg:mt-6">
            <h2 className="mt-4 mb-3 text-xl">After this turn</h2>
            <ol className="space-y-2.5">
              {next.map((side, i) => (
                <li key={i} className="flex items-center gap-2.5"><SideDot side={side} /> <span className="truncate">{duel.sides[side].name}</span></li>
              ))}
            </ol>
          </section>
        </div>
      )}

      <PlayerSheet
        // The turn can pass while this is open, when the clock runs out.
        entry={choosing && opened?.key === key ? opened.entry : null}
        side={s}
        team={draft.selections.map((x) => x.player)}
        busy={seat.busy}
        hideRatings={hideRatings}
        onPick={async (entry, positionId) => {
          if (await onPick(entry, positionId)) setOpened(null);
        }}
        onClose={() => setOpened(null)}
      />
      {teamsOpen && <TeamsSheet duel={duel} first={home} entries={choosing ? entries : null} onClose={() => setTeamsOpen(false)} />}
    </Table>
  );
}

/** Every XI, one at a time. */
function TeamsSheet({ duel, first, entries, onClose }: { duel: DuelSession; first: number; entries: PoolEntry[] | null; onClose: () => void }) {
  const [side, setSide] = useState(first);
  const { name, draft } = duel.sides[side];
  const rating = duel.hideRatings ? null : latestRating(draft);
  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      side={side}
      title={`${name}'s XI`}
      description={`${xiProgress(draft)}.${rating === null ? "" : ` Team rating ${rating}.`} ${pluralize(rollsRemaining(draft), "roll")} left.`}
    >
      <div role="group" aria-label="Whose XI" className="-mx-6 mb-2 flex gap-1.5 overflow-x-auto px-6 [scrollbar-width:none]">
        {duel.sides.map((t, i) => (
          <button
            key={i}
            type="button"
            data-side={i}
            aria-pressed={i === side}
            onClick={() => setSide(i)}
            className={cn("h-11 shrink-0 rounded-full px-4 text-sm font-medium", i === side ? "bg-ink text-white" : "bg-tint text-ink")}
          >
            {t.name}
          </button>
        ))}
      </div>
      <XiList draft={draft} entries={side === activeSide(duel) ? entries : null} hideRatings={duel.hideRatings ?? false} />
    </Sheet>
  );
}
