import {
  CAREER_SEASON,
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
  playerPool(franchiseId: string, season: number): SeasonPlayer[] | null;
}

export function meanContext(contexts: SeasonContext[], weights = contexts.map(() => 1)): SeasonContext {
  const keys = Object.keys(contexts[0]) as (keyof SeasonContext)[];
  const total = weights.reduce((s, w) => s + w, 0);
  return Object.fromEntries(
    keys.map((k) => [k, contexts.reduce((s, c, i) => s + c[k] * weights[i], 0) / total]),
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
    if (seasons[0] === CAREER_SEASON) continue;
    careerContext.set(pid, meanContext(seasons.map((s) => ctx[String(s)])));
  }
  const playersById = new Map(dataset.players.map((p) => [p.id, p]));
  const format = dataset.meta.format ?? "ipl";

  const toSeasonPlayer = (ps: PlayerSeason): SeasonPlayer => {
    const key = seasonPlayerKey(ps.playerId, ps.franchiseId, ps.season);
    const player = playersById.get(ps.playerId)!;
    if (ps.season === CAREER_SEASON) {
      // League norms of the years they played, weighted by how much they played in each.
      const years = Object.entries(ps.years!);
      const context = meanContext(years.map(([y]) => ctx[y]), years.map(([, n]) => n));
      const { matches, bat, bowl, fld, recorded } = ps;
      return { key, format, player: { ...player, career: { matches, bat, bowl, fld, recorded } }, season: ps, context, careerContext: context };
    }
    return {
      key,
      format,
      player: player as Player,
      season: ps,
      context: ctx[String(ps.season)],
      careerContext: careerContext.get(ps.playerId)!,
    };
  };

  const playerPool = (franchiseId: string, season: number) => {
    const rows = byTeamSeason.get(`${franchiseId}:${season}`);
    if (!rows) return null;
    return rows.map(toSeasonPlayer).sort((a, b) => b.season.matches - a.season.matches);
  };

  return { dataset, playerPool };
}
