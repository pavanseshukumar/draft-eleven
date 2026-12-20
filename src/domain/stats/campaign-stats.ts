import type { Campaign } from "../campaign/campaign";
import { displayName } from "../types";

export interface PlayerCampaignLine {
  playerId: string;
  name: string;
  positionId: string;
  innings: number;
  runs: number;
  balls: number;
  outs: number;
  fours: number;
  sixes: number;
  high: number;
  ballsBowled: number;
  runsConceded: number;
  wickets: number;
  catches: number;
  stumpings: number;
  playerOfMatch: number;
}

/** Aggregate the drafted XI's simulated performances across a campaign. */
export function campaignPlayerStats(c: Campaign): PlayerCampaignLine[] {
  const lines = new Map<string, PlayerCampaignLine>(
    c.xi.map((s) => [
      s.player.player.id,
      {
        playerId: s.player.player.id, name: displayName(s.player.player), positionId: s.positionId,
        innings: 0, runs: 0, balls: 0, outs: 0, fours: 0, sixes: 0, high: 0,
        ballsBowled: 0, runsConceded: 0, wickets: 0, catches: 0, stumpings: 0, playerOfMatch: 0,
      },
    ]),
  );
  for (const f of c.fixtures) {
    const r = f.result;
    if (!r) continue;
    if (r.playerOfMatch.side === "A") {
      const l = lines.get(r.playerOfMatch.playerId);
      if (l) l.playerOfMatch++;
    }
    for (const inn of r.innings) {
      if (inn.battingSide === "A") {
        for (const b of inn.batting) {
          const l = lines.get(b.playerId);
          if (!l || !b.batted) continue;
          l.innings++;
          l.runs += b.runs;
          l.balls += b.balls;
          l.fours += b.fours;
          l.sixes += b.sixes;
          l.high = Math.max(l.high, b.runs);
          if (b.dismissal) l.outs++;
        }
      } else {
        for (const bw of inn.bowling) {
          const l = lines.get(bw.playerId);
          if (!l) continue;
          l.ballsBowled += bw.balls;
          l.runsConceded += bw.runs;
          l.wickets += bw.wickets;
        }
        for (const b of inn.batting) {
          const d = b.dismissal;
          if (!d?.fielderId) continue;
          const l = lines.get(d.fielderId);
          if (!l) continue;
          if (d.kind === "stumped") l.stumpings++;
          else if (d.kind === "caught" || d.kind === "caught and bowled") l.catches++;
        }
      }
    }
  }
  return [...lines.values()];
}

export function campaignTeamStats(c: Campaign) {
  const played = c.fixtures.filter((f) => f.result);
  let scored = 0, conceded = 0, battedFirstWins = 0, chasingWins = 0, battedFirst = 0, chasing = 0;
  let highest = 0, lowest = Infinity;
  for (const f of played) {
    const [i1, i2] = f.result!.innings;
    const mine = i1.battingSide === "A" ? i1 : i2;
    const theirs = i1.battingSide === "A" ? i2 : i1;
    scored += mine.runs;
    conceded += theirs.runs;
    highest = Math.max(highest, mine.runs);
    lowest = Math.min(lowest, mine.runs);
    const won = f.status === "won";
    if (i1.battingSide === "A") {
      battedFirst++;
      if (won) battedFirstWins++;
    } else {
      chasing++;
      if (won) chasingWins++;
    }
  }
  return {
    played: played.length,
    avgScored: played.length ? scored / played.length : null,
    avgConceded: played.length ? conceded / played.length : null,
    highest: played.length ? highest : null,
    lowest: played.length ? lowest : null,
    battedFirst, battedFirstWins, chasing, chasingWins,
  };
}
