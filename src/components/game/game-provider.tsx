"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  abandonDraft,
  applyRoll,
  createDraft,
  rerollRoll,
  selectPlayer,
  skipRoll,
  type DraftOptions,
  type DraftSession,
  type PoolEntry,
} from "@/domain/draft/draft";
import { cleanName } from "@/domain/duel/duel";
import { activeDraft, type GameState } from "@/domain/game-state";
import { randomSeed } from "@/domain/rng";
import type { Franchise, SeasonPlayer, TeamSeason } from "@/domain/types";
import { createRepository, type GameRepository } from "@/persistence";
import { newId } from "@/persistence/repository";

interface GameContextValue {
  ready: boolean;
  error: string | null;
  storage: GameRepository["kind"];
  state: GameState | null;
  draft: DraftSession | null;
  startDraft(options: DraftOptions): Promise<DraftSession>;
  roll(franchises: Franchise[], teamSeasons: TeamSeason[]): Promise<DraftSession>;
  reroll(franchises: Franchise[], teamSeasons: TeamSeason[]): Promise<DraftSession>;
  select(sp: SeasonPlayer, positionId: string): Promise<DraftSession>;
  skip(entries: PoolEntry[]): Promise<DraftSession>;
  abandonCurrentDraft(): Promise<void>;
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

  const commitDraft = useCallback(
    async (d: DraftSession) => {
      await repo.current!.saveDraft(d);
      const s = stateRef.current!;
      const next: GameState = {
        ...s,
        drafts: s.drafts.some((x) => x.id === d.id) ? s.drafts.map((x) => (x.id === d.id ? d : x)) : [...s.drafts, d],
      };
      stateRef.current = next;
      setState(next);
      return d;
    },
    [],
  );

  const value = useMemo<GameContextValue>(() => {
    const draft = state ? activeDraft(state) : null;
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
      async startDraft({ format, name }) {
        const s = stateRef.current!;
        const current = activeDraft(s);
        if (current && current.status === "in-progress") await commitDraft(abandonDraft(current, now()));
        return commitDraft(createDraft(newId(), randomSeed(), now(), { format, name: cleanName(name ?? "", "") }));
      },
      roll: (franchises, teamSeasons) => commitDraft(applyRoll(requireDraft(), franchises, teamSeasons, now())),
      reroll: (franchises, teamSeasons) => commitDraft(rerollRoll(requireDraft(), franchises, teamSeasons, now())),
      select: (sp, positionId) => commitDraft(selectPlayer(requireDraft(), sp, positionId, now())),
      skip: (entries) => commitDraft(skipRoll(requireDraft(), entries, now())),
      async abandonCurrentDraft() {
        const d = stateRef.current && activeDraft(stateRef.current);
        if (d) await commitDraft(abandonDraft(d, now()));
      },
      async resetAll() {
        await repo.current!.reset();
        const fresh = await repo.current!.load();
        stateRef.current = fresh;
        setState(fresh);
      },
    };
  }, [state, error, commitDraft]);

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used inside GameProvider");
  return ctx;
}
