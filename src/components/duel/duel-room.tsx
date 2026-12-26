"use client";

import { ArrowRightLeft, CircleSlash, Flag, Users } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { PlayerPool } from "@/components/draft/player-pool";
import { PositionsPanel } from "@/components/draft/positions-panel";
import { RollStage, useRollReveal } from "@/components/draft/roll-stage";
import { PositionPicker } from "@/components/draft/position-picker";
import { latestRating, TeamSheet } from "@/components/draft/team-sheet";
import { useRollPool } from "@/components/draft/use-roll-pool";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, RatingDelta } from "@/components/shared/stat";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { POSITIONS, RULES } from "@/domain/config/game-config";
import { canRoll, filledPositionIds, pendingRoll, rerollsRemaining, rollsRemaining, type PoolEntry } from "@/domain/draft/draft";
import {
  abandonDuel,
  activeSide,
  createDuel,
  duelCanSkip,
  duelEvaluate,
  duelReroll,
  duelRoll,
  duelSelect,
  duelSkip,
  pickNumber,
  type DuelSession,
  type SideIndex,
} from "@/domain/duel/duel";
import { ratingImpact } from "@/domain/rating/rating";
import { randomSeed } from "@/domain/rng";
import { displayName, type Franchise, type TeamSeason } from "@/domain/types";
import { cn } from "@/lib/utils";
import { currentDuel, getDuels, getServerDuels, saveDuel, subscribeDuels } from "@/persistence/duel-store";
import { newId } from "@/persistence/repository";
import { DuelResultView } from "./duel-result";
import { DuelScoreboard } from "./duel-scoreboard";
import { DuelSetup } from "./duel-setup";
import { SIDE_TONE } from "./side-tone";

const now = () => new Date().toISOString();

export function DuelRoom({ franchises, teamSeasons }: { franchises: Franchise[]; teamSeasons: TeamSeason[] }) {
  const duels = useSyncExternalStore(subscribeDuels, getDuels, getServerDuels);
  const [setup, setSetup] = useState<{ names: [string, string] } | null>(null);
  const [animateKey, setAnimateKey] = useState<string | null>(null);
  const [selecting, setSelecting] = useState<PoolEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [teamsOpen, setTeamsOpen] = useState(false);
  /** Set when the turn passes to the other player, until they tap to take the device. */
  const [handoff, setHandoff] = useState<SideIndex | null>(null);

  const duel = duels ? currentDuel(duels) : null;
  const side = duel ? activeSide(duel) : null;
  const draft = duel && side !== null ? duel.sides[side].draft : null;
  const roll = draft ? pendingRoll(draft) : null;
  const revealKey = duel && side !== null && roll ? `${duel.id}:${side}:${roll.index}` : undefined;
  const phase = useRollReveal(roll, revealKey !== undefined && animateKey === revealKey, revealKey);
  const { pool, error: poolError } = useRollPool(roll);
  const entries = duel && roll && pool ? duelEvaluate(duel, pool) : null;
  const seasons = useMemo(() => [...new Set(teamSeasons.map((t) => t.season))].sort(), [teamSeasons]);

  if (!duels) return <PageSkeleton />;

  const start = (names: [string, string]) => {
    if (duel?.status === "in-progress") saveDuel(abandonDuel(duel, now()));
    saveDuel(createDuel(newId(), randomSeed(), names, now()));
    setSetup(null);
  };

  const header = (actions?: React.ReactNode) => (
    <PageHeader
      eyebrow="1v1 Snake Draft"
      title="Head to head"
      description="Two players, one device. Take turns rolling and drafting in snake order; the stronger XI wins."
      actions={actions}
    />
  );

  if (setup || !duel) {
    return (
      <>
        {header()}
        <DuelSetup
          initialNames={setup?.names}
          onStart={start}
          onCancel={duel ? () => setSetup(null) : undefined}
        />
      </>
    );
  }

  if (duel.status === "finished") {
    return (
      <>
        {header()}
        <DuelResultView
          duel={duel}
          onRematch={() => start([duel.sides[1].name, duel.sides[0].name])}
          onNew={() => setSetup({ names: [duel.sides[0].name, duel.sides[1].name] })}
        />
      </>
    );
  }

  // In progress: a side is always on the clock.
  const s = side!;
  const d = draft!;
  const me = duel.sides[s];
  const tone = SIDE_TONE[s];
  const rollCheck = canRoll(d);
  const filled = filledPositionIds(d);
  const available = entries?.filter((e) => e.available).length ?? 0;
  const skip = entries ? duelCanSkip(duel, entries) : null;
  const showPool = roll !== null && phase === "revealed";

  const run = async (label: string, f: () => DuelSession, after?: (next: DuelSession) => void) => {
    setBusy(true);
    try {
      const next = f();
      saveDuel(next);
      after?.(next);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `${label} failed`);
    } finally {
      setBusy(false);
    }
  };

  const announceNext = (next: DuelSession) => {
    const n = activeSide(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (n === null) toast.success("Both XIs are in. Here's the result.");
    else if (n !== s) setHandoff(n);
    else toast(`${me.name} picks again`, { description: "Snake order: back-to-back picks at the turn." });
  };

  const doRoll = (action: typeof duelRoll) =>
    run("Roll", () => action(duel, franchises, teamSeasons, now()), (next) => {
      const r = pendingRoll(next.sides[s].draft)!;
      setAnimateKey(`${next.id}:${s}:${r.index}`);
    });

  const myTeam = me.draft.selections.map((x) => x.player);
  const pick = (entry: PoolEntry, positionId: string) => {
    const impact = ratingImpact(myTeam, entry.sp);
    run("Selection", () => duelSelect(duel, entry.sp, positionId, now()), (next) => {
      const pos = POSITIONS.find((p) => p.id === positionId)!;
      const change = impact.delta === null ? "" : impact.delta > 0 ? ` ▲${impact.delta}` : impact.delta < 0 ? ` ▼${-impact.delta}` : " ±0";
      toast.success(`${displayName(entry.sp.player)} → ${me.name}'s ${pos.label}`, {
        description: `${me.name}'s team rating ${impact.after}${change}`,
      });
      setSelecting(null);
      announceNext(next);
    });
  };
  // One open position: pick straight away. Several: ask where, and that tap is the pick.
  const choose = (entry: PoolEntry) =>
    entry.openEligible.length === 1 ? pick(entry, entry.openEligible[0].id) : setSelecting(entry);
  const myRating = latestRating(d);

  const doSkip = () => entries && run("Skip", () => duelSkip(duel, entries, now()), announceNext);

  return (
    <>
      {header(
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" aria-label="Abandon match">
              <Flag /> <span className="max-sm:hidden">Abandon match</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Abandon this match?</AlertDialogTitle>
              <AlertDialogDescription>
                Both drafts end here and no result is recorded. You can then start a new 1v1.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep playing</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  saveDuel(abandonDuel(duel, now()));
                  setSetup({ names: [duel.sides[0].name, duel.sides[1].name] });
                }}
              >
                Abandon match
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>,
      )}

      <div
        className={cn(
          "sticky top-14 z-30 -mx-4 mb-4 flex items-center gap-3 px-4 py-2.5 shadow-lg sm:top-16 sm:mx-0 sm:rounded-lg sm:px-5",
          tone.solid,
        )}
        aria-live="polite"
      >
        <div className="min-w-0 flex-1">
          <p className="text-[0.7rem] font-bold tracking-[0.16em] uppercase opacity-75">
            Pick {pickNumber(duel)} · {roll ? "choose a player" : "roll to start"}
          </p>
          <p className="truncate font-heading text-lg leading-tight font-extrabold sm:text-xl">{me.name}&apos;s turn</p>
        </div>
        <div className="tnum shrink-0 text-right">
          <p className="text-[0.65rem] font-semibold uppercase opacity-75">Rating</p>
          <p className="flex items-baseline justify-end gap-1 font-heading text-lg leading-tight font-extrabold">
            {myRating ? myRating.rating : "—"}
            {myRating && <RatingDelta delta={myRating.delta} className="text-current opacity-80" />}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-10 shrink-0 border-current/30 bg-black/10 text-current hover:bg-black/20 hover:text-current"
          onClick={() => setTeamsOpen(true)}
        >
          <Users /> Teams
        </Button>
      </div>

      <DuelScoreboard duel={duel} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <RollStage
            roll={roll}
            phase={phase}
            franchises={franchises}
            seasons={seasons}
            canRoll={rollCheck.ok}
            rollBlockedReason={rollCheck.reason}
            rollsRemaining={rollsRemaining(d)}
            rerollsRemaining={rerollsRemaining(d)}
            onRoll={() => doRoll(duelRoll)}
            onReroll={() => doRoll(duelReroll)}
            busy={busy}
            heading={`${me.name}'s roll`}
            summary={
              entries ? (
                <p className="text-sm text-muted-foreground">
                  <span className="tnum font-semibold text-victory">{available}</span> available to {me.name} ·{" "}
                  <span className="tnum font-semibold text-foreground">{entries.length - available}</span> unavailable ·{" "}
                  <span className="tnum font-semibold text-foreground">{POSITIONS.length - filled.size}</span> open positions
                </p>
              ) : (
                <Skeleton className="h-4 w-80 max-w-full" />
              )
            }
          />

          {showPool && skip?.ok && (
            <div role="alert" className="surface flex flex-col gap-3 border-gold/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CircleSlash className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Nobody here fits {me.name}&apos;s open positions</p>
                  <p className="text-sm text-muted-foreground">
                    Skipping uses one of {me.name}&apos;s {RULES.maxRolls} rolls ({rollsRemaining(d)} left) and passes the turn.
                    {rerollsRemaining(d) > 0 && " A reroll does neither."}
                  </p>
                </div>
              </div>
              <Button variant="secondary" disabled={busy} onClick={doSkip}>
                Skip turn
              </Button>
            </div>
          )}

          {roll &&
            showPool &&
            (poolError ? (
              <EmptyState title="Could not load players">{poolError}</EmptyState>
            ) : entries ? (
              <PlayerPool key={revealKey} entries={entries} filledPositionIds={filled} onSelect={choose} team={myTeam} />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-60" />
                ))}
              </div>
            ))}

          {!roll && (
            <p className="px-1 text-sm text-muted-foreground">
              {me.name}, press <span className="font-semibold text-gold">ROLL</span> to reveal your franchise and season. Players
              your opponent has drafted are off the board.
            </p>
          )}
        </div>

        <aside className="hidden space-y-5 lg:block" aria-label="Both XIs">
          {([s, s === 0 ? 1 : 0] as const).map((i) => (
            <PositionsPanel
              key={i}
              draft={duel.sides[i].draft}
              entries={i === s && showPool ? entries : null}
              className={i === s ? SIDE_TONE[i].ring : "opacity-80"}
              title={<span className={SIDE_TONE[i].text}>{duel.sides[i].name}&apos;s XI</span>}
            />
          ))}
        </aside>
      </div>

      <PositionPicker entry={selecting} team={myTeam} busy={busy} onPick={pick} onCancel={() => setSelecting(null)} />

      <TeamSheet
        open={teamsOpen}
        onOpenChange={setTeamsOpen}
        initialKey={String(s)}
        teams={([0, 1] as const).map((i) => ({
          key: String(i),
          name: duel.sides[i].name,
          draft: duel.sides[i].draft,
          entries: i === s && showPool ? entries : null,
          tone: SIDE_TONE[i],
        }))}
      />

      {handoff !== null && handoff === s && (
        <button
          type="button"
          onClick={() => setHandoff(null)}
          className={cn("fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 p-8 text-center", SIDE_TONE[handoff].solid)}
          autoFocus
        >
          <ArrowRightLeft className="size-10 opacity-80" aria-hidden="true" />
          <span className="text-sm font-bold tracking-[0.2em] uppercase opacity-75">Pass the device</span>
          <span className="font-heading text-4xl font-extrabold">{duel.sides[handoff].name}&apos;s turn</span>
          <span className="tnum text-sm font-semibold opacity-80">
            Pick {pickNumber(duel)} · {duel.sides[handoff].draft.selections.length}/{POSITIONS.length} picked
          </span>
          <span className="mt-6 rounded-full bg-black/15 px-6 py-3 text-base font-bold">Tap when ready</span>
        </button>
      )}
    </>
  );
}
