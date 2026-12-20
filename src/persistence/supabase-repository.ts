import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Campaign } from "@/domain/campaign/campaign";
import type { DraftSession } from "@/domain/draft/draft";
import type { GameState, UnlockedAchievement } from "@/domain/game-state";
import type { Fixture } from "@/domain/campaign/campaign";
import type { DraftSelection } from "@/domain/draft/draft";
import type { MatchResult } from "@/domain/simulation/types";
import { emptyState, type GameRepository } from "./repository";

interface RollRow {
  roll_index: number;
  team_id: string;
  season: number;
  team_name: string;
  rolled_at: string;
  resolution: "pending" | "selected" | "skipped";
  skip_reason: string | null;
  position_id: string | null;
  player_key: string | null;
  resolved_at: string | null;
}
interface SelectionRow {
  position_id: string;
  roll_index: number;
  selected_at: string;
  snapshot: DraftSelection["player"];
}
interface DraftRow {
  id: string;
  seed: number | string;
  status: DraftSession["status"];
  created_at: string;
  updated_at: string;
  draft_rolls: RollRow[];
  draft_selections: SelectionRow[];
}
interface ResultRow {
  result: MatchResult;
}
interface FixtureRow {
  match_no: number;
  opponent_snapshot: Fixture["opponent"];
  venue: Fixture["venue"];
  pitch: Fixture["pitch"];
  seed: number | string;
  status: Fixture["status"];
  played_at: string | null;
  match_results: ResultRow | ResultRow[] | null;
}
interface CampaignRow {
  id: string;
  draft_id: string;
  team_name: string;
  seed: number | string;
  status: Campaign["status"];
  reference: Campaign["reference"];
  xi_snapshot: Campaign["xi"];
  created_at: string;
  updated_at: string;
  fixtures: FixtureRow[];
}
interface AchievementRow {
  achievement_id: string;
  unlocked_at: string;
}

/**
 * Supabase storage. Maps the game aggregates onto the normalized tables in
 * supabase/migrations. Each browser signs in anonymously; row-level security
 * limits every row to its owner. Database constraints (unique player per
 * draft, unique position per draft, valid player-team-season, overseas limit)
 * are enforced again by Postgres.
 */
export class SupabaseRepository implements GameRepository {
  readonly kind = "supabase" as const;
  private client: SupabaseClient;
  private userId: string | null = null;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
  }

  private async uid(): Promise<string> {
    if (this.userId) return this.userId;
    const { data } = await this.client.auth.getSession();
    let id = data.session?.user.id;
    if (!id) {
      const res = await this.client.auth.signInAnonymously();
      if (res.error || !res.data.user) throw res.error ?? new Error("Anonymous sign-in failed");
      id = res.data.user.id;
    }
    this.userId = id;
    await this.check(
      this.client.from("profiles").upsert({ id, display_name: "Manager" }, { onConflict: "id", ignoreDuplicates: true }),
    );
    return id;
  }

  private async check<T extends { error: unknown }>(p: PromiseLike<T>): Promise<T> {
    const res = await p;
    if (res.error) throw res.error;
    return res;
  }

  async load(): Promise<GameState> {
    const uid = await this.uid();
    const state = emptyState(uid, new Date().toISOString());
    const [drafts, campaigns, achievements] = await Promise.all([
      this.check(
        this.client
          .from("draft_sessions")
          .select("id, seed, status, created_at, updated_at, draft_rolls(*), draft_selections(*)")
          .order("created_at"),
      ),
      this.check(
        this.client
          .from("campaigns")
          .select("id, draft_id, team_name, seed, status, reference, xi_snapshot, created_at, updated_at, fixtures(*, match_results(*))")
          .order("created_at"),
      ),
      this.check(this.client.from("user_achievements").select("achievement_id, unlocked_at")),
    ]);

    state.drafts = ((drafts.data ?? []) as unknown as DraftRow[]).map((d) => ({
      id: d.id,
      seed: Number(d.seed),
      status: d.status,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
      rolls: [...d.draft_rolls]
        .sort((a, b) => a.roll_index - b.roll_index)
        .map((r) => ({
          index: r.roll_index,
          franchiseId: r.team_id,
          season: r.season,
          teamName: r.team_name,
          rolledAt: r.rolled_at,
          resolution:
            r.resolution === "pending"
              ? null
              : r.resolution === "skipped"
                ? { type: "skipped" as const, reason: r.skip_reason ?? "", at: r.resolved_at ?? r.rolled_at }
                : { type: "selected" as const, positionId: r.position_id!, playerKey: r.player_key!, at: r.resolved_at ?? r.rolled_at },
        })),
      selections: [...d.draft_selections]
        .sort((a, b) => a.roll_index - b.roll_index)
        .map((s) => ({ positionId: s.position_id, rollIndex: s.roll_index, selectedAt: s.selected_at, player: s.snapshot })),
    }));

    state.campaigns = ((campaigns.data ?? []) as unknown as CampaignRow[]).map((c) => ({
      id: c.id,
      draftId: c.draft_id,
      teamName: c.team_name,
      seed: Number(c.seed),
      status: c.status,
      reference: c.reference,
      xi: c.xi_snapshot,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
      fixtures: [...c.fixtures]
        .sort((a, b) => a.match_no - b.match_no)
        .map((f) => ({
          matchNo: f.match_no,
          opponent: f.opponent_snapshot,
          venue: f.venue,
          pitch: f.pitch,
          seed: Number(f.seed),
          status: f.status,
          result: (Array.isArray(f.match_results) ? f.match_results[0] : f.match_results)?.result ?? null,
          playedAt: f.played_at,
        })),
    }));
    state.achievements = ((achievements.data ?? []) as unknown as AchievementRow[]).map((a) => ({
      id: a.achievement_id,
      unlockedAt: a.unlocked_at,
    }));
    return state;
  }

  async saveDraft(d: DraftSession): Promise<void> {
    const uid = await this.uid();
    await this.check(
      this.client.from("draft_sessions").upsert({
        id: d.id, profile_id: uid, seed: d.seed, status: d.status, created_at: d.createdAt, updated_at: d.updatedAt,
      }),
    );
    if (d.rolls.length) {
      await this.check(
        this.client.from("draft_rolls").upsert(
          d.rolls.map((r) => ({
            draft_id: d.id,
            roll_index: r.index,
            team_id: r.franchiseId,
            season: r.season,
            team_name: r.teamName,
            rolled_at: r.rolledAt,
            resolution: r.resolution === null ? "pending" : r.resolution.type,
            skip_reason: r.resolution?.type === "skipped" ? r.resolution.reason : null,
            position_id: r.resolution?.type === "selected" ? r.resolution.positionId : null,
            player_key: r.resolution?.type === "selected" ? r.resolution.playerKey : null,
            resolved_at: r.resolution?.at ?? null,
          })),
          { onConflict: "draft_id,roll_index" },
        ),
      );
    }
    if (d.selections.length) {
      await this.check(
        this.client.from("draft_selections").upsert(
          d.selections.map((s) => ({
            draft_id: d.id,
            position_id: s.positionId,
            player_id: s.player.player.id,
            team_id: s.player.season.franchiseId,
            season: s.player.season.season,
            roll_index: s.rollIndex,
            selected_at: s.selectedAt,
            snapshot: s.player,
          })),
          { onConflict: "draft_id,position_id" },
        ),
      );
    }
  }

  async saveCampaign(c: Campaign): Promise<void> {
    const uid = await this.uid();
    await this.check(
      this.client.from("campaigns").upsert({
        id: c.id, profile_id: uid, draft_id: c.draftId, team_name: c.teamName, seed: c.seed, status: c.status,
        reference: c.reference, xi_snapshot: c.xi, created_at: c.createdAt, updated_at: c.updatedAt,
      }),
    );
    await this.check(
      this.client.from("fixtures").upsert(
        c.fixtures.map((f) => ({
          campaign_id: c.id,
          match_no: f.matchNo,
          opponent_team_id: f.opponent.franchiseId,
          opponent_season: f.opponent.season,
          opponent_snapshot: f.opponent,
          venue: f.venue,
          pitch: f.pitch,
          seed: f.seed,
          status: f.status,
          played_at: f.playedAt,
        })),
        { onConflict: "campaign_id,match_no" },
      ),
    );
    const results = c.fixtures.filter((f) => f.result);
    if (results.length) {
      await this.check(
        this.client.from("match_results").upsert(
          results.map((f) => ({
            campaign_id: c.id,
            match_no: f.matchNo,
            winner: f.result!.winner,
            margin: f.result!.margin,
            engine_version: f.result!.engineVersion,
            result: f.result,
            played_at: f.playedAt,
          })),
          { onConflict: "campaign_id,match_no" },
        ),
      );
    }
  }

  async saveAchievements(unlocked: UnlockedAchievement[]): Promise<void> {
    const uid = await this.uid();
    if (!unlocked.length) return;
    await this.check(
      this.client.from("user_achievements").upsert(
        unlocked.map((a) => ({ profile_id: uid, achievement_id: a.id, unlocked_at: a.unlockedAt })),
        { onConflict: "profile_id,achievement_id", ignoreDuplicates: true },
      ),
    );
  }

  async reset(): Promise<void> {
    await this.client.auth.signOut();
    this.userId = null;
  }
}
