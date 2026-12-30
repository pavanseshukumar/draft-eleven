import "server-only";

import { randomInt } from "node:crypto";
import { auctionDraft, cannotTake, isFull, type AuctionSession } from "@/domain/auction/auction";
import type { Format } from "@/domain/config/formats";
import { AUCTION, POSITIONS } from "@/domain/config/game-config";
import { openPositions } from "@/domain/draft/draft";
import { eligiblePositionIds } from "@/domain/eligibility/eligibility";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import type { SeasonPlayer } from "@/domain/types";
import { getDataset } from "./dataset";

interface Candidate {
  sp: SeasonPlayer;
  rating: number;
}

const pools = new Map<Format, Map<string, Candidate[]>>();

/** Everyone who could come up for sale, under each place they can fill. */
function candidates(format: Format): Map<string, Candidate[]> {
  let pool = pools.get(format);
  if (!pool) {
    const { dataset, playerPool } = getDataset(format);
    pool = new Map(POSITIONS.map((p) => [p.id, []]));
    for (const { franchiseId, season } of dataset.teamSeasons)
      for (const sp of playerPool(franchiseId, season) ?? []) {
        if (sp.season.matches < (season ? AUCTION.minSeasonMatches : AUCTION.minCareerMatches)) continue;
        const candidate = { sp, rating: rateSeasonPlayer(sp).overall };
        for (const id of eligiblePositionIds(sp)) pool.get(id)!.push(candidate);
      }
    pools.set(format, pool);
  }
  return pool;
}

/** The next player for sale: someone at least one of `sides` can take, for a place most of them need. Benches are for anyone. Null when nobody is left. */
export function drawLot(s: AuctionSession, sides: number[]): SeasonPlayer | null {
  const buyers = sides.filter((i) => !isFull(s.sides[i]));
  const gone = new Set(s.sales.map((x) => x.player.player.id));
  const wanted = (sp: SeasonPlayer) => !gone.has(sp.player.id) && buyers.some((i) => cannotTake(s.sides[i], sp, s.format) === null);
  const pool = candidates(s.format);
  const open = buyers.map((i) => {
    const gaps = openPositions(auctionDraft(s, i));
    return new Set((gaps.length > 0 ? gaps : POSITIONS).map((p) => p.id));
  });
  // Once nobody is left for the places people need, the rest can still fill their benches.
  const needed = POSITIONS.map((p) => ({ id: p.id, weight: open.filter((o) => o.has(p.id)).length ** 2 }));
  return pickFrom(needed.filter((p) => p.weight > 0)) ?? pickFrom(needed.filter((p) => p.weight === 0).map((p) => ({ ...p, weight: 1 })));

  function pickFrom(places: { id: string; weight: number }[]): SeasonPlayer | null {
    while (places.length > 0) {
      let at = randomInt(places.reduce((sum, p) => sum + p.weight, 0));
      const { id } = places.find((p) => (at -= p.weight) < 0)!;
      const left = [...pool.get(id)!];
      const found: Candidate[] = [];
      while (left.length > 0 && found.length < 3) {
        const i = randomInt(left.length);
        const candidate = left[i];
        left[i] = left.at(-1)!;
        left.pop();
        if (wanted(candidate.sp)) found.push(candidate);
      }
      // Half the time the best of three, so that players worth fighting over keep turning up.
      if (found.length > 0) return (randomInt(2) ? found.reduce((a, b) => (b.rating > a.rating ? b : a)) : found[0]).sp;
      places = places.filter((p) => p.id !== id);
    }
    return null;
  }
}
