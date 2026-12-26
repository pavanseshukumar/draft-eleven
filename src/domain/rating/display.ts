/**
 * Display scale for ratings.
 *
 * The rating model scores a league-average player 50, which bunches whole teams
 * into the 50s and 60s. These anchors stretch that range for the screen: an
 * average IPL side reads about 70 and an outstanding draft about 90.
 *
 * Presentation only. Sorting and versus results use the underlying scores. The scale never reverses an order, and it rises by at least
 * one point per point up to 79 (the strongest XI the dataset allows under the overseas
 * limit), so two different team ratings never look the same.
 *
 * Team balance is already a 40–99 index and is shown as it is.
 */
const ANCHORS: readonly (readonly [score: number, shown: number])[] = [
  [0, 10],
  [30, 40],
  [50, 66],
  [60, 79],
  [79, 98],
  [84, 99],
  [99, 99],
];

/** Unrounded display value, for averages that need decimals. */
export function scaleRating(score: number): number {
  const x = Math.max(0, Math.min(99, score));
  const i = Math.max(1, ANCHORS.findIndex(([s]) => x <= s));
  const [x0, y0] = ANCHORS[i - 1];
  const [x1, y1] = ANCHORS[i];
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}

/** The whole number shown to players for an underlying rating. */
export function displayRating(score: number): number;
export function displayRating(score: number | null): number | null;
export function displayRating(score: number | null): number | null {
  return score === null ? null : Math.round(scaleRating(score));
}
