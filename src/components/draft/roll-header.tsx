"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import type { FormatConfig } from "@/domain/config/formats";
import type { DraftRoll } from "@/domain/draft/draft";
import type { Franchise } from "@/domain/types";
import { cn } from "@/lib/utils";

export type RollPhase = "idle" | "team" | "season" | "done";

const TEAM_MS = 800;
const SEASON_MS = 650;
const TICK_MS = 80;

const reducedMotion = "(prefers-reduced-motion: reduce)";
const useReducedMotion = () =>
  useSyncExternalStore(
    (listener) => {
      const query = window.matchMedia(reducedMotion);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => window.matchMedia(reducedMotion).matches,
    () => false,
  );

/** The team settles first, then the season. The roll itself was already decided. */
export function useRollReveal(key: string | null, animate: boolean, hasSeasons: boolean): RollPhase {
  const still = useReducedMotion();
  const [stage, setStage] = useState<{ key: string; phase: "season" | "done" } | null>(null);
  const run = key !== null && animate && !still;
  useEffect(() => {
    if (!run) return;
    const timers = hasSeasons
      ? [setTimeout(() => setStage({ key, phase: "season" }), TEAM_MS), setTimeout(() => setStage({ key, phase: "done" }), TEAM_MS + SEASON_MS)]
      : [setTimeout(() => setStage({ key, phase: "done" }), TEAM_MS)];
    return () => timers.forEach(clearTimeout);
  }, [key, run, hasSeasons]);
  if (key === null) return "idle";
  if (!run) return "done";
  return stage?.key === key ? stage.phase : "team";
}

/** Flicks through `items` while active. */
function useTicker<T>(items: T[], active: boolean): T | undefined {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setI((x) => x + 1), TICK_MS);
    return () => clearInterval(id);
  }, [active]);
  return items[i % items.length];
}

export function RollHeader({
  roll,
  phase,
  format,
  franchises,
  seasons,
  watching,
  rerolls,
  lowOnRolls,
  busy,
  onRoll,
  onReroll,
}: {
  roll: DraftRoll | null;
  phase: RollPhase;
  format: FormatConfig;
  franchises: Franchise[];
  seasons: number[];
  /** The name of whoever is rolling, when it isn't this device's turn. */
  watching: string | null;
  rerolls: number;
  /** Set when there are hardly more rolls left than places to fill. */
  lowOnRolls: string | null;
  busy: boolean;
  onRoll: () => void;
  onReroll: () => void;
}) {
  const team = useTicker(franchises, phase === "team");
  const season = useTicker(seasons, phase === "season");

  if (!roll)
    return (
      <>
        <h2 className="text-3xl">{watching ? `${watching} is about to roll` : format.hasSeasons ? "Roll a team and a season" : "Roll a country"}</h2>
        {lowOnRolls && !watching && <p className="mt-2">{lowOnRolls}</p>}
        {!watching && <Button size="lg" className="mt-6" disabled={busy} onClick={onRoll}>Roll</Button>}
      </>
    );

  const teamName = phase === "team" ? (team?.names.at(-1)?.name ?? roll.teamName) : roll.teamName;
  const moving = phase === "team" || phase === "season";
  return (
    <div className={cn("flex items-end justify-between gap-x-3 gap-y-3", !format.hasSeasons && "flex-wrap")}>
      <div className={format.hasSeasons ? "w-0 flex-1" : "min-w-0"} aria-hidden={moving}>
        {format.hasSeasons ? (
          <>
            {/* The name may run on above the Reroll button. */}
            <h2 className="w-max max-w-[calc(100vw-3rem)] text-lg font-medium">{teamName}</h2>
            <p className={cn("-ml-1 text-4xl font-semibold tracking-[-0.04em] transition-opacity duration-150", moving && "tnum opacity-45")}>
              {phase === "team" ? "20··" : phase === "season" ? (season ?? roll.season) : roll.season}
            </p>
          </>
        ) : (
          <>
            <p className="text-lg font-medium">{format.careerLabel}s</p>
            <h2 className={cn("text-3xl transition-opacity duration-150 sm:text-4xl", moving && "opacity-45")}>{teamName}</h2>
          </>
        )}
      </div>
      {phase === "done" && !watching && (
        <Button variant="white" className="mb-2 px-4" disabled={busy || rerolls === 0} onClick={onReroll}>
          Reroll <span className="font-normal">{rerolls} left</span>
        </Button>
      )}
      <p className="sr-only" aria-live="polite">{phase === "done" && `Rolled ${roll.teamName}${format.hasSeasons ? `, ${roll.season}` : ""}.`}</p>
    </div>
  );
}
