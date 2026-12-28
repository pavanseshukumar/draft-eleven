"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Ball } from "@/components/ui/ball";
import { Button } from "@/components/ui/button";
import type { FormatConfig } from "@/domain/config/formats";
import type { DraftRoll } from "@/domain/draft/draft";
import type { Franchise } from "@/domain/types";
import { cn } from "@/lib/utils";

export type RollPhase = "idle" | "team" | "season" | "done";

/** The least time the names spin. Waiting for the server counts towards it. */
const TEAM_MS = 480;
const SEASON_MS = 360;
const TICK_MS = 120;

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

/** The team settles first, then the season. `spinning` starts the show before the server has answered. */
export function useRollReveal(key: string | null, animate: boolean, hasSeasons: boolean, spinning: boolean): RollPhase {
  const still = useReducedMotion();
  const [stage, setStage] = useState<{ key: string; phase: "season" | "done" } | null>(null);
  const run = key !== null && animate && !still;
  const spinningSince = useRef<number | null>(null);
  useEffect(() => {
    if (spinning) spinningSince.current = Date.now();
  }, [spinning]);
  useEffect(() => {
    if (!run) return;
    const spun = spinningSince.current === null ? 0 : Date.now() - spinningSince.current;
    spinningSince.current = null;
    const team = Math.max(0, TEAM_MS - spun);
    const timers = hasSeasons
      ? [setTimeout(() => setStage({ key, phase: "season" }), team), setTimeout(() => setStage({ key, phase: "done" }), team + SEASON_MS)]
      : [setTimeout(() => setStage({ key, phase: "done" }), team)];
    return () => timers.forEach(clearTimeout);
  }, [key, run, hasSeasons]);
  if (spinning) return "team";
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

/** One height for every phase, so the sheet below never jumps. */
const AREA = "flex min-h-27 animate-appear flex-col items-start justify-center";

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
  const still = useReducedMotion();
  const team = useTicker(franchises, phase === "team" && !still);
  const season = useTicker(seasons, phase === "season");

  if (phase === "idle")
    return (
      <div key="idle" className={AREA}>
        <h2 className="text-2xl md:text-3xl">{watching ? `${watching} is about to roll` : format.hasSeasons ? "Roll a team and a season" : "Roll a country"}</h2>
        {lowOnRolls && !watching && <p className="mt-1 text-sm">{lowOnRolls}</p>}
        {!watching && <Button size="lg" className="mt-4" disabled={busy} onClick={onRoll}>Roll</Button>}
      </div>
    );

  const teamName = phase === "team" || !roll ? (still ? "Rolling…" : team?.names.at(-1)?.name) : roll.teamName;
  const moving = phase === "team" || phase === "season";
  return (
    <div key="roll" className={AREA}>
    <div className={cn("flex w-full items-end justify-between gap-x-3 gap-y-3", !format.hasSeasons && "flex-wrap")}>
      <div className={format.hasSeasons ? "w-0 flex-1" : "min-w-0"} aria-hidden={moving}>
        {format.hasSeasons ? (
          <>
            {/* The name may run on above the Reroll button. */}
            <h2 className="w-max max-w-[calc(100vw-3rem)] text-lg font-medium"><span key={teamName} className="inline-block animate-roll-in">{teamName}</span></h2>
            <p className={cn("-ml-0.5 text-[3.5rem] leading-[1.05] font-semibold tracking-[-0.04em] transition-opacity duration-150", moving && "tnum opacity-45")}>
              <span key={phase === "season" ? season : phase} className="inline-block animate-roll-in">
                {phase === "team" ? "20··" : phase === "season" ? (season ?? roll?.season) : roll?.season}
              </span>
            </p>
          </>
        ) : (
          <>
            <p className="text-lg font-medium">{format.careerLabel}s</p>
            <h2 className={cn("text-3xl transition-opacity duration-150 sm:text-[3.5rem]", moving && "opacity-45")}><span key={teamName} className="inline-block animate-roll-in">{teamName}</span></h2>
          </>
        )}
      </div>
      {moving && <Ball className="mb-1 size-12" />}
      {phase === "done" && !watching && (
        <Button variant="white" className="mb-1 px-4" disabled={busy || rerolls === 0} onClick={onReroll}>
          Reroll <span className="font-normal">{rerolls} left</span>
        </Button>
      )}
      <p className="sr-only" aria-live="polite">{phase === "done" && roll && `Rolled ${roll.teamName}${format.hasSeasons ? `, ${roll.season}` : ""}.`}</p>
    </div>
    </div>
  );
}
