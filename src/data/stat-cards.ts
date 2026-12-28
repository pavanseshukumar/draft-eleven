import type { CardSet, StatCard } from "@/domain/cards/cards";
import { CAREER_SEASON, displayName, recordedPart, type Dataset, type StatLine } from "@/domain/types";

function toCard(
  player: Dataset["players"][number],
  line: StatLine,
  teams: { id: string; label: string }[],
  years: number[],
): StatCard {
  const name = displayName(player);
  const recorded = recordedPart(line).bat;
  return {
    id: player.id,
    name,
    alias: player.name === name ? null : player.name,
    teams: teams.map((t) => t.id),
    teamsLabel: teams.map((t) => t.label).join(", "),
    from: Math.min(...years),
    to: Math.max(...years),
    matches: line.matches,
    innings: line.bat.inns ?? Math.max(recorded.inns, line.bat.outs ?? 0),
    runs: line.bat.runs,
    ballsFaced: recorded.balls,
    highScore: line.bat.hs,
    highScoreNotOut: line.bat.hsNo,
    batAverage: line.bat.avg,
    strikeRate: line.bat.sr,
    hundreds: line.bat.hundreds,
    sixes: line.bat.sixes,
    sixesRecorded: recorded.sixes,
    wickets: line.bowl.wkts,
    ballsBowled: line.bowl.balls,
    bowlAverage: line.bowl.avg,
    economy: line.bowl.econ,
    fiveWickets: line.bowl.fiveW,
    catches: line.fld.ct,
    stumpings: line.fld.st,
  };
}

/** Career cards for one dataset: one per player in the IPL, one per player and country elsewhere. */
export function buildCardSet(dataset: Dataset): CardSet {
  const players = new Map(dataset.players.map((p) => [p.id, p]));
  const franchises = new Map(dataset.franchises.map((f) => [f.id, f]));
  const cards: StatCard[] = [];
  const seasonRows = new Map<string, Dataset["playerSeasons"]>();

  for (const ps of dataset.playerSeasons) {
    if (ps.season === CAREER_SEASON) {
      const years = ps.span ?? Object.keys(ps.years ?? {}).map(Number);
      cards.push(toCard(players.get(ps.playerId)!, ps, [{ id: ps.franchiseId, label: ps.teamName }], years));
    } else {
      const rows = seasonRows.get(ps.playerId);
      if (rows) rows.push(ps);
      else seasonRows.set(ps.playerId, [ps]);
    }
  }
  for (const [id, rows] of seasonRows) {
    const player = players.get(id)!;
    const inOrder = [...rows].sort((a, b) => a.season - b.season);
    const teams = [...new Set(inOrder.map((r) => r.franchiseId))].map((t) => ({ id: t, label: franchises.get(t)!.short }));
    cards.push(toCard(player, player.career!, teams, rows.map((r) => r.season)));
  }

  return {
    cards,
    teams: dataset.franchises.map((f) => ({
      id: f.id,
      short: f.short,
      name: f.names.at(-1)!.name,
      primary: f.primary,
      secondary: f.secondary,
    })),
  };
}
