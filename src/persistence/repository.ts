import type { Campaign } from "@/domain/campaign/campaign";
import type { DraftSession } from "@/domain/draft/draft";
import type { GameState, UnlockedAchievement } from "@/domain/game-state";

/**
 * Storage boundary. Gameplay logic never talks to a backend directly; the
 * client store calls a repository with whole aggregates after each action.
 */
export interface GameRepository {
  readonly kind: "local" | "supabase";
  load(): Promise<GameState>;
  saveDraft(draft: DraftSession): Promise<void>;
  saveCampaign(campaign: Campaign): Promise<void>;
  saveAchievements(unlocked: UnlockedAchievement[]): Promise<void>;
  reset(): Promise<void>;
}

export function emptyState(profileId: string, now: string): GameState {
  return {
    version: 1,
    profile: { id: profileId, displayName: "Manager", createdAt: now },
    drafts: [],
    campaigns: [],
    achievements: [],
  };
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
