import type { Campaign } from "./campaign/campaign";
import type { DraftSession } from "./draft/draft";

export interface Profile {
  id: string;
  displayName: string;
  createdAt: string;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: string;
}

/** Everything persisted for one player. Storage backends map this to their own layout. */
export interface GameState {
  version: 1;
  profile: Profile;
  drafts: DraftSession[];
  campaigns: Campaign[];
  achievements: UnlockedAchievement[];
}

export const activeDraft = (s: GameState) =>
  [...s.drafts].reverse().find((d) => d.status === "in-progress" || d.status === "complete") ?? null;

export const activeCampaign = (s: GameState) =>
  [...s.campaigns].reverse().find((c) => c.status === "in-progress") ?? null;

export const campaignForDraft = (s: GameState, draftId: string) =>
  [...s.campaigns].reverse().find((c) => c.draftId === draftId) ?? null;
