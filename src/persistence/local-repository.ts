import type { Campaign } from "@/domain/campaign/campaign";
import type { DraftSession } from "@/domain/draft/draft";
import type { GameState, UnlockedAchievement } from "@/domain/game-state";
import { emptyState, newId, type GameRepository } from "./repository";

const KEY = "draft-xi:state:v1";

/** Demo-mode storage in the browser. No account or credentials required. */
export class LocalRepository implements GameRepository {
  readonly kind = "local" as const;

  private read(): GameState {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameState;
        if (parsed.version === 1) return parsed;
      }
    } catch {
      // Corrupt or unavailable storage: start fresh below.
    }
    const fresh = emptyState(newId(), new Date().toISOString());
    this.write(fresh);
    return fresh;
  }

  private write(state: GameState) {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  }

  private update(fn: (s: GameState) => GameState) {
    this.write(fn(this.read()));
  }

  async load(): Promise<GameState> {
    return this.read();
  }

  async saveDraft(draft: DraftSession): Promise<void> {
    this.update((s) => ({
      ...s,
      drafts: s.drafts.some((d) => d.id === draft.id)
        ? s.drafts.map((d) => (d.id === draft.id ? draft : d))
        : [...s.drafts, draft],
    }));
  }

  async saveCampaign(campaign: Campaign): Promise<void> {
    this.update((s) => ({
      ...s,
      campaigns: s.campaigns.some((c) => c.id === campaign.id)
        ? s.campaigns.map((c) => (c.id === campaign.id ? campaign : c))
        : [...s.campaigns, campaign],
    }));
  }

  async saveAchievements(unlocked: UnlockedAchievement[]): Promise<void> {
    this.update((s) => {
      const have = new Set(s.achievements.map((a) => a.id));
      return { ...s, achievements: [...s.achievements, ...unlocked.filter((a) => !have.has(a.id))] };
    });
  }

  async reset(): Promise<void> {
    window.localStorage.removeItem(KEY);
  }
}
