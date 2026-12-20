import { POSITIONS } from "../config/game-config";
import type { DraftSelection } from "../draft/draft";
import { roleProfile } from "../eligibility/eligibility";
import { rateSeasonPlayer } from "../rating/rating";
import { displayName, type SeasonPlayer } from "../types";
import type { SimPlayer, SimTeam } from "./types";

export function toSimPlayer(sp: SeasonPlayer): SimPlayer {
  const r = rateSeasonPlayer(sp);
  const c = sp.player.career;
  return {
    id: sp.player.id,
    key: sp.key,
    name: displayName(sp.player),
    shortName: sp.player.name,
    bowlingType: sp.player.bowlingType,
    wicketkeeper: sp.player.wicketkeeper,
    batting: r.batting,
    bowling: r.bowling,
    bat: r.bat,
    bowl: r.bowl,
    catchRate: c.matches ? c.fld.ct / c.matches : 0,
  };
}

/** Batting order for a drafted XI: configured order, with the tail sorted by batting ability. */
export function orderDraftedXI(selections: DraftSelection[]): SeasonPlayer[] {
  const withOrder = selections.map((s) => ({
    sp: s.player,
    order: POSITIONS.find((p) => p.id === s.positionId)?.battingOrder ?? 11,
    batting: rateSeasonPlayer(s.player).batting,
  }));
  withOrder.sort((a, b) => a.order - b.order);
  const top = withOrder.filter((x) => x.order <= 7);
  const tail = withOrder.filter((x) => x.order > 7).sort((a, b) => b.batting - a.batting);
  return [...top, ...tail].map((x) => x.sp);
}

/** Batting order for an opponent XI: by historical order of arrival, openers first. */
export function orderByHistory(players: SeasonPlayer[]): SeasonPlayer[] {
  return [...players].sort((a, b) => {
    const pa = roleProfile(a).averagePosition ?? 11;
    const pb = roleProfile(b).averagePosition ?? 11;
    return pa - pb;
  });
}

export function toSimTeam(name: string, short: string, color: string, orderedPlayers: SeasonPlayer[]): SimTeam {
  return { name, short, color, players: orderedPlayers.map(toSimPlayer) };
}
