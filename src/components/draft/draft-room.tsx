"use client";

import { CircleSlash, Dices, PartyPopper, RotateCcw, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useGame } from "@/components/game/game-provider";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, RatingDelta, Stat } from "@/components/shared/stat";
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
import {
  canRoll,
  canSkip,
  evaluatePool,
  filledPositionIds,
  overseasCount,
  pendingRoll,
  rerollsRemaining,
  rollsRemaining,
  rollsUsed,
  type PoolEntry,
} from "@/domain/draft/draft";
import { displayName, type Franchise, type TeamSeason } from "@/domain/types";
import { ratingImpact, ratingProgression, teamRating } from "@/domain/rating/rating";
import { PlayerPool } from "./player-pool";
import { PositionsPanel } from "./positions-panel";
import { RollStage, useRollReveal } from "./roll-stage";
import { RollHistory } from "./roll-history";
import { PositionPicker } from "./position-picker";
import { MobileTeamBar, RatingChip, TeamSheet } from "./team-sheet";
import { useRollPool } from "./use-roll-pool";

export function DraftRoom({ franchises, teamSeasons }: { franchises: Franchise[]; teamSeasons: TeamSeason[] }) {
  const game = useGame();
  const draft = game.draft;
  const roll = draft ? pendingRoll(draft) : null;
  const [animateIndex, setAnimateIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [selecting, setSelecting] = useState<PoolEntry | null>(null);
  const [teamOpen, setTeamOpen] = useState(false);

  const seasons = useMemo(() => [...new Set(teamSeasons.map((t) => t.season))].sort(), [teamSeasons]);
  const phase = useRollReveal(roll, roll !== null && animateIndex === roll.index);

  const { pool, error: poolError } = useRollPool(roll);

  const entries = useMemo(() => (draft && pool && roll ? evaluatePool(draft, pool) : null), [draft, pool, roll]);

  if (!game.ready) return game.error ? <EmptyState title="Could not load your game">{game.error}</EmptyState> : <PageSkeleton />;

  if (!draft) {
    return (
      <>
        <PageHeader eyebrow="Draft Room" title="Build your XI" />
        <EmptyState
          icon={<Dices className="size-10" />}
          title="No draft in progress"
          action={<Button size="lg" onClick={() => game.startDraft()}>Start a new draft</Button>}
        >
          Each roll gives you a real IPL franchise and season. Pick one player who actually played for them that year and place
          them in an open position. Fill all eleven.
        </EmptyState>
      </>
    );
  }

  const rollCheck = canRoll(draft);
  const filled = filledPositionIds(draft);
  const available = entries?.filter((e) => e.available).length ?? 0;
  const unavailable = entries ? entries.length - available : 0;
  const skip = entries ? canSkip(draft, entries) : null;
  const team = draft.selections.map((s) => s.player);
  const latestStep = ratingProgression(team).at(-1);

  const doRoll = async (action: typeof game.roll) => {
    setBusy(true);
    try {
      const next = await action(franchises, teamSeasons);
      setAnimateIndex(pendingRoll(next)!.index);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Roll failed");
    } finally {
      setBusy(false);
    }
  };

  const pick = async (entry: PoolEntry, positionId: string) => {
    setBusy(true);
    try {
      const impact = ratingImpact(team, entry.sp);
      await game.select(entry.sp, positionId);
      const pos = POSITIONS.find((p) => p.id === positionId)!;
      const change = impact.delta === null ? "" : impact.delta > 0 ? ` ▲${impact.delta}` : impact.delta < 0 ? ` ▼${-impact.delta}` : " ±0";
      toast.success(`${displayName(entry.sp.player)} → ${pos.label}`, { description: `Team rating ${impact.after}${change}` });
      setSelecting(null);
      // On a phone the pool can be long: bring the ROLL button back into view.
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Selection failed");
    } finally {
      setBusy(false);
    }
  };

  const doSkip = async () => {
    if (!entries) return;
    setBusy(true);
    try {
      await game.skip(entries);
      toast("Roll skipped", { description: "No eligible players for your open positions. The roll counts as used." });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Skip failed");
    } finally {
      setBusy(false);
    }
  };

  const showPool = roll !== null && phase === "revealed";
  // One open position: pick straight away. Several: ask where, and that tap is the pick.
  const choose = (entry: PoolEntry) =>
    entry.openEligible.length === 1 ? pick(entry, entry.openEligible[0].id) : setSelecting(entry);

  return (
    <>
      <PageHeader
        eyebrow="Draft Room"
        title="Build your XI"
        description="Roll a franchise and a season, then draft one player who played for them that year into an open position."
        actions={
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm">
                <RotateCcw /> New draft
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Start a new draft?</AlertDialogTitle>
                <AlertDialogDescription>
                  {draft.status === "in-progress"
                    ? "Your current draft will be abandoned. Its rolls and selections stay in your history but cannot be resumed."
                    : "Your completed XI stays saved. A fresh draft starts with eleven empty positions."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep current draft</AlertDialogCancel>
                <AlertDialogAction onClick={() => game.startDraft()}>Start new draft</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        }
      />

      <dl className="surface mb-4 grid grid-cols-3 gap-3 p-3 sm:mb-5 sm:grid-cols-5 sm:gap-4 sm:p-4">
        <Stat
          label="Team rating"
          value={
            latestStep ? (
              <span className="flex items-baseline gap-2">
                {latestStep.rating}
                <RatingDelta delta={latestStep.delta} className="text-sm" />
              </span>
            ) : (
              "—"
            )
          }
          tone="gold"
          hint={
            <span className="hidden sm:inline">
              {latestStep ? (latestStep.delta === null ? "After your first pick" : "Change from your last pick") : "Rated after your first pick"}
            </span>
          }
        />
        <Stat label="Picks" value={`${draft.selections.length}/${POSITIONS.length}`} />
        <Stat label="Rolls used" value={`${rollsUsed(draft)}/${RULES.maxRolls}`} />
        <Stat label="Rerolls left" value={`${rerollsRemaining(draft)}/${RULES.maxRerolls}`} className="max-sm:hidden" />
        <Stat label="Overseas" value={`${overseasCount(draft)}/${RULES.maxOverseas}`} className="max-sm:hidden" />
      </dl>

      {draft.status === "complete" && (
        <div className="surface mb-5 flex flex-col items-start gap-3 border-victory/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <PartyPopper className="size-6 text-victory" aria-hidden="true" />
            <div>
              <p className="font-heading font-bold">
                Your XI is complete · Final team rating{" "}
                <span className="tnum text-gold">{teamRating(draft.selections.map((s) => s.player))}</span>
              </p>
              <p className="text-sm text-muted-foreground">All eleven positions are filled. Review the batting, bowling and balance breakdown.</p>
            </div>
          </div>
          <Button asChild>
            <Link href="/xi">Review My XI</Link>
          </Button>
        </div>
      )}
      {draft.status === "exhausted" && (
        <div className="surface mb-5 flex flex-col items-start gap-3 border-error/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-heading font-bold">Out of draft opportunities</p>
            <p className="text-sm text-muted-foreground">
              All {RULES.maxRolls} rolls were used before the XI was complete. Start a new draft to try again.
            </p>
          </div>
          <Button onClick={() => game.startDraft()}>Start new draft</Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <RollStage
            roll={roll}
            phase={phase}
            franchises={franchises}
            seasons={seasons}
            canRoll={rollCheck.ok}
            rollBlockedReason={rollCheck.reason}
            rollsRemaining={rollsRemaining(draft)}
            rerollsRemaining={rerollsRemaining(draft)}
            onRoll={() => doRoll(game.roll)}
            onReroll={() => doRoll(game.reroll)}
            busy={busy}
            summary={
              entries ? (
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  <span className="tnum font-semibold text-victory">{available}</span> available ·{" "}
                  <span className="tnum font-semibold text-foreground">{unavailable}</span> unavailable ·{" "}
                  <span className="tnum font-semibold text-foreground">{POSITIONS.length - filled.size}</span> open positions
                  <span className="max-sm:hidden">
                    {" "}· {entries.length} players appeared for {roll?.teamName} in {roll?.season}
                  </span>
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
                  <p className="font-semibold">No eligible players for your open positions</p>
                  <p className="text-sm text-muted-foreground">
                    You can skip this roll. It still counts as one of your {RULES.maxRolls} draft opportunities.
                    {rerollsRemaining(draft) > 0 && " A reroll does not."}
                  </p>
                </div>
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="secondary" disabled={busy}>Skip roll</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Skip this roll?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {roll?.teamName} {roll?.season} has no available player for your open positions. Skipping uses one draft
                      opportunity ({rollsRemaining(draft)} left) and is recorded in your draft history.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={doSkip}>Skip roll</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}

          {roll && showPool && (
            poolError ? (
              <EmptyState title="Could not load players">{poolError}</EmptyState>
            ) : entries ? (
              <PlayerPool key={roll.index} entries={entries} filledPositionIds={filled} onSelect={choose} team={team} />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-60" />
                ))}
              </div>
            )
          )}

          {!roll && draft.status === "in-progress" && (
            <p className="px-1 text-sm text-muted-foreground">
              Press <span className="font-semibold text-gold">ROLL</span> to reveal your next franchise and season. Positions are
              never rolled — you decide where each player fits.
            </p>
          )}
        </div>

        <aside className="hidden space-y-5 lg:block" aria-label="Draft progress">
          <PositionsPanel draft={draft} entries={showPool ? entries : null} />
          <RollHistory draft={draft} />
        </aside>
      </div>

      <PositionPicker entry={selecting} team={team} busy={busy} onPick={pick} onCancel={() => setSelecting(null)} />

      <MobileTeamBar>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">
            Your XI · <span className="tnum font-semibold text-foreground">{draft.selections.length}/{POSITIONS.length}</span>
          </p>
          <RatingChip draft={draft} />
        </div>
        <Button variant="outline" className="h-11 px-4" onClick={() => setTeamOpen(true)}>
          <Users /> View XI
        </Button>
      </MobileTeamBar>
      <TeamSheet
        open={teamOpen}
        onOpenChange={setTeamOpen}
        teams={[{ key: "me", name: "You", title: "Your XI", draft, entries: showPool ? entries : null, extra: <RollHistory draft={draft} /> }]}
      />
    </>
  );
}
