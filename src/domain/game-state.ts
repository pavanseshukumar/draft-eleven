import type { DraftSession } from "./draft/draft";

export interface Profile {
  id: string;
  displayName: string;
  createdAt: string;
}

/** Everything persisted for one player. Storage backends map this to their own layout. */
export interface GameState {
  version: 1;
  profile: Profile;
  drafts: DraftSession[];
}

export const activeDraft = (s: GameState) =>
  [...s.drafts].reverse().find((d) => d.status === "in-progress" || d.status === "complete") ?? null;
