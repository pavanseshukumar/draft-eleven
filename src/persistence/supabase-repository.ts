import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Format } from "@/domain/config/formats";
import type { DraftSelection, DraftSession } from "@/domain/draft/draft";
import type { GameState } from "@/domain/game-state";
import { emptyState, type GameRepository } from "./repository";

interface RollRow {
  roll_index: number;
  team_id: string;
  season: number;
  team_name: string;
  rolled_at: string;
  resolution: "pending" | "selected" | "skipped" | "rerolled";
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
  format: Format;
  name: string | null;
  seed: number | string;
  status: DraftSession["status"];
  created_at: string;
  updated_at: string;
  draft_rolls: RollRow[];
  draft_selections: SelectionRow[];
}

/**
 * Supabase storage. Maps the game aggregates onto the normalized tables in
 * supabase/migrations. Each browser signs in anonymously; row-level security
 * limits every row to its owner. Database constraints (unique player per
 * draft, unique position per draft, valid player-team-season, overseas and per-country limits)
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
    const drafts = await this.check(
      this.client
        .from("draft_sessions")
        .select("id, format, name, seed, status, created_at, updated_at, draft_rolls(*), draft_selections(*)")
        .order("created_at"),
    );

    state.drafts = ((drafts.data ?? []) as unknown as DraftRow[]).map((d) => ({
      id: d.id,
      format: d.format,
      ...(d.name ? { name: d.name } : {}),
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
                : r.resolution === "rerolled"
                  ? { type: "rerolled" as const, at: r.resolved_at ?? r.rolled_at }
                  : { type: "selected" as const, positionId: r.position_id!, playerKey: r.player_key!, at: r.resolved_at ?? r.rolled_at },
        })),
      selections: [...d.draft_selections]
        .sort((a, b) => a.roll_index - b.roll_index)
        .map((s) => ({ positionId: s.position_id, rollIndex: s.roll_index, selectedAt: s.selected_at, player: s.snapshot })),
    }));

    return state;
  }

  async saveDraft(d: DraftSession): Promise<void> {
    const uid = await this.uid();
    await this.check(
      this.client.from("draft_sessions").upsert({
        id: d.id, profile_id: uid, format: d.format ?? "ipl", name: d.name ?? null, seed: d.seed, status: d.status, created_at: d.createdAt, updated_at: d.updatedAt,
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

  async reset(): Promise<void> {
    await this.client.auth.signOut();
    this.userId = null;
  }
}
