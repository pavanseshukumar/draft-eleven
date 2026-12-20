"use client";

import { CircleSlash, Dices, PartyPopper, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useGame } from "@/components/game/game-provider";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, Stat } from "@/components/shared/stat";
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
  rollsRemaining,
  type PoolEntry,
} from "@/domain/draft/draft";
import { displayName, type Franchise, type SeasonPlayer, type TeamSeason } from "@/domain/types";
import { PlayerPool } from "./player-pool";
import { PositionsPanel } from "./positions-panel";
import { RollStage, useRollReveal } from "./roll-stage";
import { RollHistory } from "./roll-history";
import { SelectDialog } from "./select-dialog";

const poolCache = new Map<string, SeasonPlayer[]>();

async function fetchPool(franchiseId: string, season: number): Promise<SeasonPlayer[]> {
  const key = `${franchiseId}:${season}`;
  if (poolCache.has(key)) return poolCache.get(key)!;
  const res = await fetch(`/api/pool?franchise=${encodeURIComponent(franchiseId)}&season=${season}`);
  if (!res.ok) throw new Error("Could not load the player pool.");
  const { players } = (await res.json()) as { players: SeasonPlayer[] };
  poolCache.set(key, players);
  return players;
}

export function DraftRoom({ franchises, teamSeasons }: { franchises: Franchise[]; teamSeasons: TeamSeason[] }) {
  const game = useGame();
  const draft = game.draft;
  const roll = draft ? pendingRoll(draft) : null;
  const [animateIndex, setAnimateIndex] = useState<number | null>(null);
  const [poolState, setPoolState] = useState<{ key: string; players?: SeasonPlayer[]; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [selecting, setSelecting] = useState<PoolEntry | null>(null);

  const seasons = useMemo(() => [...new Set(teamSeasons.map((t) => t.season))].sort(), [teamSeasons]);
  const phase = useRollReveal(roll, roll !== null && animateIndex === roll.index);

  const rollKey = roll ? `${roll.franchiseId}:${roll.season}` : null;
  useEffect(() => {
    if (!rollKey) return;
    let cancelled = false;
    const [franchiseId, season] = rollKey.split(":");
    fetchPool(franchiseId, Number(season))
      .then((players) => !cancelled && setPoolState({ key: rollKey, players }))
      .catch((e: Error) => !cancelled && setPoolState({ key: rollKey, error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [rollKey]);
  const pool = poolState?.key === rollKey ? (poolState.players ?? null) : null;
  const poolError = poolState?.key === rollKey ? (poolState.error ?? null) : null;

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

  const doRoll = async () => {
    setBusy(true);
    try {
      const next = await game.roll(franchises, teamSeasons);
      setAnimateIndex(pendingRoll(next)!.index);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Roll failed");
    } finally {
      setBusy(false);
    }
  };

  const confirmSelect = async (positionId: string) => {
    if (!selecting) return;
    setBusy(true);
    try {
      await game.select(selecting.sp, positionId);
      const pos = POSITIONS.find((p) => p.id === positionId)!;
      toast.success(`${displayName(selecting.sp.player)} joins your XI`, { description: `${pos.label} · ${selecting.sp.season.teamName} ${selecting.sp.season.season}` });
      setSelecting(null);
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

      <dl className="surface mb-5 grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
        <Stat label="Positions filled" value={`${draft.selections.length}/${POSITIONS.length}`} tone="gold" />
        <Stat label="Rolls used" value={`${draft.rolls.length}/${RULES.maxRolls}`} />
        <Stat label="Opportunities left" value={rollsRemaining(draft)} />
        <Stat label="Overseas" value={`${overseasCount(draft)}/${RULES.maxOverseas}`} />
      </dl>

      {draft.status === "complete" && (
        <div className="surface mb-5 flex flex-col items-start gap-3 border-victory/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <PartyPopper className="size-6 text-victory" aria-hidden="true" />
            <div>
              <p className="font-heading font-bold">Your XI is complete</p>
              <p className="text-sm text-muted-foreground">All eleven positions are filled. Review the team, then take on the league.</p>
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

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <RollStage
            roll={roll}
            phase={phase}
            franchises={franchises}
            seasons={seasons}
            canRoll={rollCheck.ok}
            rollBlockedReason={rollCheck.reason}
            rollsRemaining={rollsRemaining(draft)}
            onRoll={doRoll}
            busy={busy}
            summary={
              entries ? (
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  <span className="tnum font-semibold text-victory">{available}</span> available ·{" "}
                  <span className="tnum font-semibold text-foreground">{unavailable}</span> unavailable ·{" "}
                  <span className="tnum font-semibold text-foreground">{POSITIONS.length - filled.size}</span> open positions ·{" "}
                  {entries.length} players appeared for {roll?.teamName} in {roll?.season}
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
              <PlayerPool entries={entries} filledPositionIds={filled} onSelect={setSelecting} />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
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

        <aside className="space-y-5" aria-label="Draft progress">
          <PositionsPanel draft={draft} entries={showPool ? entries : null} />
          <RollHistory draft={draft} />
        </aside>
      </div>

      <SelectDialog entry={selecting} busy={busy} onCancel={() => setSelecting(null)} onConfirm={confirmSelect} />
    </>
  );
}
