import { buildOpponent, type OpponentTeam } from "@/domain/campaign/campaign";
import {
  seasonPlayerKey,
  type Dataset,
  type Player,
  type PlayerSeason,
  type SeasonContext,
  type SeasonPlayer,
} from "@/domain/types";

/** Pure, framework-free index over a dataset. Used by the server and by tests. */
export interface DatasetIndex {
  dataset: Dataset;
  reference: SeasonContext;
  playerPool(franchiseId: string, season: number): SeasonPlayer[] | null;
  allOpponents(): OpponentTeam[];
}

export function meanContext(contexts: SeasonContext[]): SeasonContext {
  const keys = Object.keys(contexts[0]) as (keyof SeasonContext)[];
  return Object.fromEntries(
    keys.map((k) => [k, contexts.reduce((s, c) => s + c[k], 0) / contexts.length]),
  ) as unknown as SeasonContext;
}

export function indexDataset(dataset: Dataset): DatasetIndex {
  const byTeamSeason = new Map<string, PlayerSeason[]>();
  const seasonsOfPlayer = new Map<string, number[]>();
  for (const ps of dataset.playerSeasons) {
    const k = `${ps.franchiseId}:${ps.season}`;
    if (!byTeamSeason.has(k)) byTeamSeason.set(k, []);
    byTeamSeason.get(k)!.push(ps);
    if (!seasonsOfPlayer.has(ps.playerId)) seasonsOfPlayer.set(ps.playerId, []);
    seasonsOfPlayer.get(ps.playerId)!.push(ps.season);
  }
  const ctx = dataset.meta.seasonContext;
  const careerContext = new Map<string, SeasonContext>();
  for (const [pid, seasons] of seasonsOfPlayer) {
    careerContext.set(pid, meanContext(seasons.map((s) => ctx[String(s)])));
  }
  const playersById = new Map<string, Player>(dataset.players.map((p) => [p.id, p]));
  const reference = meanContext(Object.values(ctx));

  const toSeasonPlayer = (ps: PlayerSeason): SeasonPlayer => ({
    key: seasonPlayerKey(ps.playerId, ps.franchiseId, ps.season),
    player: playersById.get(ps.playerId)!,
    season: ps,
    context: ctx[String(ps.season)],
    careerContext: careerContext.get(ps.playerId)!,
  });

  const playerPool = (franchiseId: string, season: number) => {
    const rows = byTeamSeason.get(`${franchiseId}:${season}`);
    if (!rows) return null;
    return rows.map(toSeasonPlayer).sort((a, b) => b.season.matches - a.season.matches);
  };

  let opponents: OpponentTeam[] | null = null;
  const allOpponents = () => {
    if (!opponents) {
      const fr = new Map(dataset.franchises.map((f) => [f.id, f]));
      opponents = dataset.teamSeasons
        .map((ts) => ({ teamSeason: ts, franchise: fr.get(ts.franchiseId)!, squad: playerPool(ts.franchiseId, ts.season) ?? [] }))
        .filter((t) => t.squad.length >= 11)
        .map(buildOpponent)
        .filter((o) => o.players.length === 11);
    }
    return opponents;
  };

  return { dataset, reference, playerPool, allOpponents };
}
