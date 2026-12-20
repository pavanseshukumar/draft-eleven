"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ACHIEVEMENTS, evaluateAchievements } from "@/domain/achievements/achievements";
import { abandonCampaign, createCampaign, playNextMatch, type Campaign, type OpponentTeam } from "@/domain/campaign/campaign";
import {
  abandonDraft,
  applyRoll,
  createDraft,
  selectPlayer,
  skipRoll,
  type DraftSession,
  type PoolEntry,
} from "@/domain/draft/draft";
import { activeCampaign, activeDraft, type GameState } from "@/domain/game-state";
import { hashSeed, randomSeed } from "@/domain/rng";
import type { Franchise, SeasonContext, SeasonPlayer, TeamSeason } from "@/domain/types";
import { createRepository, type GameRepository } from "@/persistence";
import { newId } from "@/persistence/repository";

interface GameContextValue {
  ready: boolean;
  error: string | null;
  storage: GameRepository["kind"];
  state: GameState | null;
  draft: DraftSession | null;
  campaign: Campaign | null;
  startDraft(): Promise<DraftSession>;
  roll(franchises: Franchise[], teamSeasons: TeamSeason[]): Promise<DraftSession>;
  select(sp: SeasonPlayer, positionId: string): Promise<DraftSession>;
  skip(entries: PoolEntry[]): Promise<DraftSession>;
  abandonCurrentDraft(): Promise<void>;
  startCampaign(teamName: string): Promise<Campaign>;
  playMatch(): Promise<Campaign>;
  endCampaign(): Promise<void>;
  resetAll(): Promise<void>;
}

const GameContext = createContext<GameContextValue | null>(null);

const now = () => new Date().toISOString();
const storageKind = (): GameRepository["kind"] =>
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "supabase" : "local";

export function GameProvider({ children }: { children: React.ReactNode }) {
  const repo = useRef<GameRepository | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef<GameState | null>(null);

  useEffect(() => {
    repo.current = createRepository();
    repo.current
      .load()
      .then((loaded) => {
        stateRef.current = loaded;
        setState(loaded);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your game data."));
  }, []);

  const unlock = useCallback(async (next: GameState) => {
    const have = new Set(next.achievements.map((a) => a.id));
    const ids = evaluateAchievements({ drafts: next.drafts, campaigns: next.campaigns }, have);
    if (!ids.length) return next;
    const unlocked = ids.map((id) => ({ id, unlockedAt: now() }));
    await repo.current!.saveAchievements(unlocked);
    for (const id of ids) {
      const a = ACHIEVEMENTS.find((x) => x.id === id)!;
      toast.success(`Achievement unlocked — ${a.title}`, { description: a.description });
    }
    return { ...next, achievements: [...next.achievements, ...unlocked] };
  }, []);

  const commitDraft = useCallback(
    async (d: DraftSession) => {
      await repo.current!.saveDraft(d);
      const s = stateRef.current!;
      let next: GameState = {
        ...s,
        drafts: s.drafts.some((x) => x.id === d.id) ? s.drafts.map((x) => (x.id === d.id ? d : x)) : [...s.drafts, d],
      };
      next = await unlock(next);
      stateRef.current = next;
      setState(next);
      return d;
    },
    [unlock],
  );

  const commitCampaign = useCallback(
    async (c: Campaign) => {
      await repo.current!.saveCampaign(c);
      const s = stateRef.current!;
      let next: GameState = {
        ...s,
        campaigns: s.campaigns.some((x) => x.id === c.id) ? s.campaigns.map((x) => (x.id === c.id ? c : x)) : [...s.campaigns, c],
      };
      next = await unlock(next);
      stateRef.current = next;
      setState(next);
      return c;
    },
    [unlock],
  );

  const value = useMemo<GameContextValue>(() => {
    const draft = state ? activeDraft(state) : null;
    const campaign = state ? activeCampaign(state) : null;
    const requireDraft = () => {
      const d = stateRef.current && activeDraft(stateRef.current);
      if (!d) throw new Error("Start a draft first.");
      return d;
    };
    return {
      ready: state !== null,
      error,
      storage: storageKind(),
      state,
      draft,
      campaign,
      async startDraft() {
        const s = stateRef.current!;
        const current = activeDraft(s);
        if (current && current.status === "in-progress") await commitDraft(abandonDraft(current, now()));
        return commitDraft(createDraft(newId(), randomSeed(), now()));
      },
      roll: (franchises, teamSeasons) => commitDraft(applyRoll(requireDraft(), franchises, teamSeasons, now())),
      select: (sp, positionId) => commitDraft(selectPlayer(requireDraft(), sp, positionId, now())),
      skip: (entries) => commitDraft(skipRoll(requireDraft(), entries, now())),
      async abandonCurrentDraft() {
        const d = stateRef.current && activeDraft(stateRef.current);
        if (d) await commitDraft(abandonDraft(d, now()));
      },
      async startCampaign(teamName) {
        const d = requireDraft();
        const seed = hashSeed(d.id, d.seed, "campaign", stateRef.current!.campaigns.length);
        const res = await fetch("/api/campaign/opponents", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ seed }),
        });
        if (!res.ok) throw new Error("Could not generate fixtures.");
        const body = (await res.json()) as { opponents: OpponentTeam[]; reference: SeasonContext };
        const c = createCampaign({ id: newId(), draft: d, teamName, opponents: body.opponents, reference: body.reference, seed, now: now() });
        return commitCampaign(c);
      },
      async playMatch() {
        const c = stateRef.current && activeCampaign(stateRef.current);
        if (!c) throw new Error("No active campaign.");
        return commitCampaign(playNextMatch(c, now()));
      },
      async endCampaign() {
        const c = stateRef.current && activeCampaign(stateRef.current);
        if (c) await commitCampaign(abandonCampaign(c, now()));
      },
      async resetAll() {
        await repo.current!.reset();
        const fresh = await repo.current!.load();
        stateRef.current = fresh;
        setState(fresh);
      },
    };
  }, [state, error, commitDraft, commitCampaign]);

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used inside GameProvider");
  return ctx;
}
