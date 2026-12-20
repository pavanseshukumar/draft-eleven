import type { DraftSession } from "@/domain/draft/draft";
import type { GameState } from "@/domain/game-state";

/**
 * Storage boundary. Gameplay logic never talks to a backend directly; the
 * client store calls a repository with whole aggregates after each action.
 */
export interface GameRepository {
  readonly kind: "local" | "supabase";
  load(): Promise<GameState>;
  saveDraft(draft: DraftSession): Promise<void>;
  reset(): Promise<void>;
}

export function emptyState(profileId: string, now: string): GameState {
  return {
    version: 1,
    profile: { id: profileId, displayName: "Manager", createdAt: now },
    drafts: [],
  };
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
