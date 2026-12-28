import { formatOf, type Format } from "../config/formats";
import { RULES } from "../config/game-config";
import { roleProfile } from "../eligibility/eligibility";
import { recordedPart, type BattingLine, type SeasonContext, type SeasonPlayer, type StatLine } from "../types";
import { displayRating } from "./display";

/**
 * Transparent rating model.
 *
 * Every index is a ratio to the league average of the same season, so players
 * from 2009 (≈7.5 runs per over) and 2025 (≈9.6) are comparable. Small samples
 * are shrunk towards the player's career, and the career is shrunk towards
 * a below-average prior — a player with little evidence is never assumed good.
 *
 *   srIdx    = player strike rate / league strike rate           (1.0 = league average)
 *   avgIdx   = (runs / league average + K·prior) / (dismissals + K)
 *   runIdx   = runs conceded per ball / league economy per ball  (< 1.0 is good)
 *   wktIdx   = wickets per ball / league wickets per ball         (> 1.0 is good)
 *
 * The IPL and T20 weights (other formats: RATING_MODELS):
 *   batting rating = 50 + 60·ln(srIdx) + 22·ln(avgIdx)            clamped to 1–99
 *   bowling rating = 50 − 70·ln(runIdx) + 25·ln(wktIdx)           clamped to 1–99
 */
export const RATING_MODEL = {
  srPriorBalls: 60,
  avgPriorDismissals: 4,
  bowlPriorBalls: 120,
  unknownBatterSrIdx: 0.85,
  unknownBatterAvgIdx: 0.55,
  unknownBowlerRunIdx: 1.12,
  unknownBowlerWktIdx: 0.75,
  minBallsToRateBowling: 24,
  battingWeights: { sr: 60, avg: 22 },
  bowlingWeights: { econ: 70, wkt: 25 },
  keeperBonus: 3,
  /** Batting and bowling score of the stand-in that holds each open position of an unfinished XI. */
  openPositionScore: 30,
} as const;

type RatingModel = Omit<
  { [K in keyof typeof RATING_MODEL]: number },
  "battingWeights" | "bowlingWeights"
> & { battingWeights: { sr: number; avg: number }; bowlingWeights: { econ: number; wkt: number } };

/**
 * What wins matches differs by format: scoring fast matters most in T20s, scoring many in
 * Tests, and ODIs sit in between. International records are whole careers, so a short one
 * has to last much longer than an IPL season before it is trusted.
 */
export const RATING_MODELS: Record<Format, RatingModel> = {
  ipl: RATING_MODEL,
  t20: {
    ...RATING_MODEL,
    srPriorBalls: 200,
    avgPriorDismissals: 14,
    bowlPriorBalls: 300,
  },
  odi: {
    ...RATING_MODEL,
    srPriorBalls: 500,
    avgPriorDismissals: 25,
    bowlPriorBalls: 1000,
    minBallsToRateBowling: 60,
    battingWeights: { sr: 40, avg: 36 },
    bowlingWeights: { econ: 60, wkt: 36 },
  },
  test: {
    ...RATING_MODEL,
    srPriorBalls: 1000,
    avgPriorDismissals: 30,
    bowlPriorBalls: 3000,
    minBallsToRateBowling: 120,
    battingWeights: { sr: 10, avg: 44 },
    bowlingWeights: { econ: 50, wkt: 50 },
  },
};

const modelFor = (sp: SeasonPlayer) => RATING_MODELS[formatOf(sp).id];

export interface BattingIndex {
  srIdx: number;
  avgIdx: number;
  fourIdx: number;
  sixIdx: number;
}

export interface BowlingIndex {
  runIdx: number;
  wktIdx: number;
  /** Share of historical balls bowled in each phase (career), for bowling plans. */
  phaseShare: { pp: number; mid: number; death: number };
}

export interface PlayerRating {
  batting: number;
  bowling: number | null;
  overall: number;
  bat: BattingIndex;
  bowl: BowlingIndex;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const shrink = (value: number, weight: number, prior: number, priorWeight: number) =>
  (value * weight + prior * priorWeight) / (weight + priorWeight);

const dismissals = (b: BattingLine) => b.outs ?? (b.inns ?? 0) - (b.no ?? 0);

export function battingIndex(sp: SeasonPlayer): BattingIndex {
  const M = modelFor(sp);
  const { season, player, context: ctx, careerContext: cctx } = sp;
  // Averages use career totals. Scoring rates need balls faced, so they use the ball-by-ball part of the career.
  const [careerBat, seasonBat] = [player.career.bat, season.bat];
  const c = recordedPart(player.career).bat;
  const s = recordedPart(season).bat;

  const careerSr = c.balls ? c.runs / c.balls / (cctx.batStrikeRate / 100) : M.unknownBatterSrIdx;
  const careerSrIdx = shrink(careerSr, c.balls, M.unknownBatterSrIdx, M.srPriorBalls);
  const seasonSr = s.balls ? s.runs / s.balls / (ctx.batStrikeRate / 100) : careerSrIdx;
  const srIdx = shrink(seasonSr, s.balls, careerSrIdx, M.srPriorBalls);

  const K = M.avgPriorDismissals;
  const careerAvgIdx = (careerBat.runs / cctx.batAverage + K * M.unknownBatterAvgIdx) / (dismissals(careerBat) + K);
  const avgIdx = (seasonBat.runs / ctx.batAverage + K * careerAvgIdx) / (dismissals(seasonBat) + K);

  const careerFour = c.balls ? c.fours / c.balls / cctx.fourPerBall : 0.8;
  const careerSix = c.balls ? c.sixes / c.balls / cctx.sixPerBall : 0.6;
  const cFour = shrink(careerFour, c.balls, 0.8, M.srPriorBalls);
  const cSix = shrink(careerSix, c.balls, 0.6, M.srPriorBalls);
  const fourIdx = shrink(s.balls ? s.fours / s.balls / ctx.fourPerBall : cFour, s.balls, cFour, M.srPriorBalls);
  const sixIdx = shrink(s.balls ? s.sixes / s.balls / ctx.sixPerBall : cSix, s.balls, cSix, M.srPriorBalls);

  return { srIdx, avgIdx, fourIdx, sixIdx };
}

function econPerBall(ctx: SeasonContext) {
  return ctx.economy / 6;
}

export function bowlingIndex(sp: SeasonPlayer): BowlingIndex {
  const M = modelFor(sp);
  const { season, player, context: ctx, careerContext: cctx } = sp;
  // Runs conceded are unknown for a wicketless career total: fall back to the ball-by-ball part.
  const known = (line: StatLine) => (line.bowl.runs === null ? recordedPart(line).bowl : { ...line.bowl, runs: line.bowl.runs });
  const c = known(player.career);
  const s = known(season);
  const phase = recordedPart(player.career).bowl.phase;
  const K = M.bowlPriorBalls;

  const careerRun = c.balls ? c.runs / c.balls / econPerBall(cctx) : M.unknownBowlerRunIdx;
  const careerRunIdx = shrink(careerRun, c.balls, M.unknownBowlerRunIdx, K);
  const runIdx = shrink(s.balls ? s.runs / s.balls / econPerBall(ctx) : careerRunIdx, s.balls, careerRunIdx, K);

  const careerWkt = c.balls ? (c.wkts * cctx.bowlStrikeRate) / c.balls : M.unknownBowlerWktIdx;
  const careerWktIdx = shrink(careerWkt, c.balls, M.unknownBowlerWktIdx, K);
  const wktIdx = shrink(s.balls ? (s.wkts * ctx.bowlStrikeRate) / s.balls : careerWktIdx, s.balls, careerWktIdx, K);

  const total = phase.pp[1] + phase.mid[1] + phase.death[1];
  const phaseShare = total
    ? { pp: phase.pp[1] / total, mid: phase.mid[1] / total, death: phase.death[1] / total }
    : { pp: 0.3, mid: 0.45, death: 0.25 };
  return { runIdx, wktIdx, phaseShare };
}

export function battingRating(b: BattingIndex, W: RatingModel["battingWeights"] = RATING_MODEL.battingWeights): number {
  return Math.round(clamp(50 + W.sr * Math.log(b.srIdx) + W.avg * Math.log(b.avgIdx), 1, 99));
}

export function bowlingRatingOf(b: BowlingIndex, W: RatingModel["bowlingWeights"] = RATING_MODEL.bowlingWeights): number {
  return Math.round(clamp(50 - W.econ * Math.log(b.runIdx) + W.wkt * Math.log(b.wktIdx), 1, 99));
}

export function rateSeasonPlayer(sp: SeasonPlayer): PlayerRating {
  const bat = battingIndex(sp);
  const bowl = bowlingIndex(sp);
  const M = modelFor(sp);
  const batting = battingRating(bat, M.battingWeights);
  const rated = sp.season.bowl.balls >= M.minBallsToRateBowling ||
    sp.player.career.bowl.balls >= M.minBallsToRateBowling * 3;
  const bowling = rated ? bowlingRatingOf(bowl, M.bowlingWeights) : null;
  const role = roleProfile(sp).primaryRole;

  let overall: number;
  if (role === "Bowler") overall = bowling ?? batting;
  else if (role === "All-rounder") {
    const hi = Math.max(batting, bowling ?? 0);
    const lo = Math.min(batting, bowling ?? 0);
    overall = 0.65 * hi + 0.35 * lo + 6;
  } else if (role === "Wicketkeeper-Batter") overall = batting + M.keeperBonus;
  else overall = batting;
  return { batting, bowling, overall: Math.round(clamp(overall, 1, 99)), bat, bowl };
}

export interface TeamStrength {
  batting: number;
  bowling: number;
  allRound: number;
  overall: number;
}

/**
 * Team strength summary: top-seven batting, top-five bowling and balance.
 *
 * Open positions count as a weak stand-in. Without that, an unfinished XI would be averaged
 * over the few players it has, and a great batter would lower the bowling average (and a
 * great bowler the batting average) just by joining. A complete XI has no stand-ins.
 */
export function teamStrength(players: SeasonPlayer[]): TeamStrength {
  const ratings = players.map(rateSeasonPlayer);
  const standIns = Array<number>(Math.max(0, RULES.squadSize - players.length)).fill(RATING_MODEL.openPositionScore);
  const meanOfBest = (scores: number[], n: number) => {
    const best = [...scores, ...standIns].sort((a, b) => b - a).slice(0, n);
    return Math.round(best.reduce((s, x) => s + x, 0) / best.length);
  };
  const batting = meanOfBest(ratings.map((r) => r.batting), 7);
  const bowling = meanOfBest(ratings.map((r) => r.bowling ?? 0), 5);
  const dual = ratings.filter((r) => r.batting >= 45 && (r.bowling ?? 0) >= 45).length;
  const allRound = Math.round(clamp(40 + dual * 15, 0, 99));
  return { batting, bowling, allRound, overall: Math.round(batting * 0.45 + bowling * 0.45 + allRound * 0.1) };
}

/**
 * Team rating as shown on screen, or null for an empty team (a rating of nobody means
 * nothing). Changes are measured between shown ratings, so they always add up on screen.
 * Use `teamStrength` to compare teams.
 */
export function teamRating(players: SeasonPlayer[]): number | null {
  return players.length ? displayRating(teamStrength(players).overall) : null;
}

export interface RatingStep {
  /** Team rating straight after this pick. */
  rating: number;
  /** Change from the rating before this pick; null for the first pick. */
  delta: number | null;
}

/** The team rating after every pick, in pick order, so each selection shows how it moved the team. */
export function ratingProgression(picks: SeasonPlayer[]): RatingStep[] {
  let before: number | null = null;
  return picks.map((_, i) => {
    const rating = teamRating(picks.slice(0, i + 1))!;
    const step = { rating, delta: before === null ? null : rating - before };
    before = rating;
    return step;
  });
}

/** What the team rating would become if `candidate` joined `team`. */
export function ratingImpact(team: SeasonPlayer[], candidate: SeasonPlayer) {
  const before = teamRating(team);
  const after = teamRating([...team, candidate])!;
  return { before, after, delta: before === null ? null : after - before };
}
