"use client";

import { useEffect, useState } from "react";
import type { DraftRoll } from "@/domain/draft/draft";
import type { SeasonPlayer } from "@/domain/types";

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

/** Loads the players who appeared for the rolled franchise-season. */
export function useRollPool(roll: DraftRoll | null) {
  const [state, setState] = useState<{ key: string; players?: SeasonPlayer[]; error?: string } | null>(null);
  const rollKey = roll ? `${roll.franchiseId}:${roll.season}` : null;
  useEffect(() => {
    if (!rollKey) return;
    let cancelled = false;
    const [franchiseId, season] = rollKey.split(":");
    fetchPool(franchiseId, Number(season))
      .then((players) => !cancelled && setState({ key: rollKey, players }))
      .catch((e: Error) => !cancelled && setState({ key: rollKey, error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [rollKey]);
  return {
    pool: state?.key === rollKey ? (state.players ?? null) : null,
    error: state?.key === rollKey ? (state.error ?? null) : null,
  };
}
