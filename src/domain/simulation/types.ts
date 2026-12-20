import type { BattingIndex, BowlingIndex } from "../rating/rating";
import type { SeasonContext } from "../types";

export type Pitch = "balanced" | "flat" | "slow" | "green";
export type Venue = "home" | "away";

export const PITCH_LABELS: Record<Pitch, { label: string; note: string }> = {
  balanced: { label: "Balanced", note: "Even contest between bat and ball" },
  flat: { label: "Flat", note: "Batting-friendly, bowlers under pressure" },
  slow: { label: "Slow turner", note: "Grip for spinners, harder to score" },
  green: { label: "Green top", note: "Movement for seamers early" },
};

/** Everything the engine needs to know about one player. Built from historical stats. */
export interface SimPlayer {
  id: string;
  key: string;
  name: string;
  shortName: string;
  bowlingType: "pace" | "spin" | null;
  wicketkeeper: boolean;
  batting: number;
  bowling: number | null;
  bat: BattingIndex;
  bowl: BowlingIndex;
  /** Catches per match in IPL career — drives catch allocation. */
  catchRate: number;
}

export interface SimTeam {
  name: string;
  short: string;
  color: string;
  /** Batting order, 11 players. */
  players: SimPlayer[];
}

export interface MatchSetup {
  seed: number;
  pitch: Pitch;
  /** Venue from the perspective of team A (the user's XI). */
  venue: Venue;
  reference: SeasonContext;
  teamA: SimTeam;
  teamB: SimTeam;
}

export type DismissalKind = "caught" | "bowled" | "lbw" | "stumped" | "run out" | "caught and bowled";

export interface BatterCard {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dismissal: { kind: DismissalKind; bowlerId: string | null; fielderId: string | null; text: string } | null;
  batted: boolean;
}

export interface BowlerCard {
  playerId: string;
  name: string;
  balls: number;
  runs: number;
  wickets: number;
  maidens: number;
  dots: number;
  wides: number;
  noballs: number;
}

export interface FallOfWicket {
  wicket: number;
  runs: number;
  over: string;
  playerId: string;
  name: string;
}

export interface InningsResult {
  battingSide: "A" | "B";
  team: string;
  runs: number;
  wickets: number;
  balls: number;
  extras: { wides: number; noballs: number; byes: number; legbyes: number };
  batting: BatterCard[];
  bowling: BowlerCard[];
  fallOfWickets: FallOfWicket[];
  /** Runs scored in each over (for run-rate charts). */
  overRuns: number[];
  /** Wickets fallen in each over. */
  overWickets: number[];
  target: number | null;
}

export interface SuperOverResult {
  aRuns: number;
  aWickets: number;
  bRuns: number;
  bWickets: number;
  decidedBy: "runs" | "boundaries";
}

export interface MatchResult {
  seed: number;
  engineVersion: string;
  toss: { winner: "A" | "B"; decision: "bat" | "bowl" };
  innings: [InningsResult, InningsResult];
  winner: "A" | "B";
  margin: string;
  superOver: SuperOverResult | null;
  playerOfMatch: { playerId: string; name: string; side: "A" | "B"; summary: string };
}
