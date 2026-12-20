import { LocalRepository } from "./local-repository";
import type { GameRepository } from "./repository";
import { SupabaseRepository } from "./supabase-repository";

/**
 * Pick the storage backend. Without Supabase environment variables the game
 * runs in demo mode with browser storage — no credentials needed.
 */
export function createRepository(): GameRepository {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) return new SupabaseRepository(url, key);
  return new LocalRepository();
}

export type { GameRepository } from "./repository";
