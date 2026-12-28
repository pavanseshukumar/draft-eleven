/**
 * Central, data-only game configuration. Gameplay code reads every rule and
 * threshold from here so the composition and eligibility model can change
 * without touching logic.
 */

export type PositionRequirement =
  | "opener"
  | "topOrder"
  | "middleOrder"
  | "finisher"
  | "allRounder"
  | "wicketkeeper"
  | "paceBowler"
  | "spinBowler"
  | "bowler";

export interface PositionDef {
  id: string;
  label: string;
  short: string;
  requirement: PositionRequirement;
  /** Ground zone used by the My XI layout. */
  zone: "top" | "middle" | "lower" | "keeper" | "attack";
  /** Default batting order slot (1-based), used to list an XI in batting order. */
  battingOrder: number;
}

export const POSITIONS: PositionDef[] = [
  { id: "opener-1", label: "Opening Batter 1", short: "OPN", requirement: "opener", zone: "top", battingOrder: 1 },
  { id: "opener-2", label: "Opening Batter 2", short: "OPN", requirement: "opener", zone: "top", battingOrder: 2 },
  { id: "top-order", label: "Top-order Batter", short: "TOP", requirement: "topOrder", zone: "top", battingOrder: 3 },
  { id: "middle-order", label: "Middle-order Batter", short: "MID", requirement: "middleOrder", zone: "middle", battingOrder: 4 },
  { id: "finisher", label: "Finisher", short: "FIN", requirement: "finisher", zone: "middle", battingOrder: 6 },
  { id: "all-rounder", label: "All-rounder", short: "AR", requirement: "allRounder", zone: "middle", battingOrder: 7 },
  { id: "wicketkeeper", label: "Wicketkeeper", short: "WK", requirement: "wicketkeeper", zone: "keeper", battingOrder: 5 },
  { id: "fast-1", label: "Fast Bowler 1", short: "PACE", requirement: "paceBowler", zone: "attack", battingOrder: 8 },
  { id: "fast-2", label: "Fast Bowler 2", short: "PACE", requirement: "paceBowler", zone: "attack", battingOrder: 10 },
  { id: "spinner", label: "Spinner", short: "SPIN", requirement: "spinBowler", zone: "attack", battingOrder: 9 },
  { id: "bowler", label: "Bowler", short: "BOWL", requirement: "bowler", zone: "attack", battingOrder: 11 },
];

export const REQUIREMENT_LABELS: Record<PositionRequirement, string> = {
  opener: "Opened the batting regularly",
  topOrder: "Batted in the top four regularly",
  middleOrder: "Batted at 3–6 regularly",
  finisher: "Batted at 5–8 with a high strike rate",
  allRounder: "Bowled regularly and batted in the top seven",
  wicketkeeper: "Recorded as a wicketkeeper",
  paceBowler: "Regular pace bowler",
  spinBowler: "Regular spin bowler",
  bowler: "Regular bowler",
};

export const RULES = {
  squadSize: 11,
  maxOverseas: 4,
  minWicketkeepers: 1,
  minBowlingOptions: 5,
  /** Total rolls available in one draft (each roll is one draft opportunity). */
  maxRolls: 25,
  /** Pending rolls each team may swap for a new one per draft. A reroll does not use up a draft opportunity. */
  maxRerolls: 2,
  /** A roll with no eligible player may be skipped (it still consumes the opportunity). */
  allowSkipWhenNoEligible: true,
  /** Whether a roll with eligible players may be skipped voluntarily. */
  allowVoluntarySkip: false,
  /** Replacing a selected player is not allowed in the standard mode. */
  allowReplacement: false,
  /** How the roll picks a team-season. */
  rollStrategy: "franchise-then-season" as "franchise-then-season" | "team-season-uniform",
} as const;

/** How many teams can share one device in a versus draft. */
export const VERSUS = { minTeams: 2, maxTeams: 6 } as const;

/** Trump Cards: see `src/domain/trumps/`. */
export const TRUMPS = {
  minPlayers: 2,
  maxPlayers: 4,
  /** Calls each player makes in the main game. At most 5: every card dealt has five stats that are never blank. */
  callOptions: [3, 5],
  maxSuperOvers: 3,
  /** Cards are dealt from this many of the most experienced players. */
  poolSize: 200,
  /** Batting rates need this many innings and bowling rates this many balls, or the card shows a dash. */
  minInnings: 10,
  minBallsBowled: 120,
} as const;

/** Noughts & Crosses: see `src/domain/noughts/`. */
export const NOUGHTS = {
  steals: 1,
  /** Every square has at least this many answers. Later numbers are fallbacks. */
  minAnswers: [6, 3, 1],
  /** Wrong answers and passes in a row, by both sides together, that end a stuck match. */
  maxBlankTurns: 6,
} as const;

/**
 * Eligibility thresholds. Shares are fractions of batting innings by order of
 * arrival at the crease (derived from ball-by-ball data).
 */
export const ELIGIBILITY = {
  /** Use season data when the player batted at least this many innings, else career. */
  minSeasonInningsForSample: 3,
  minSeasonBallsForBowlingSample: 36,
  openerShare: 0.4,
  topOrderShare: 0.5, // positions 1-4
  middleOrderShare: 0.4, // positions 3-6
  finisherShare: 0.4, // positions 5-8
  finisherMinStrikeRate: 130,
  finisherMinBalls: 30,
  /** Genuine bowler: average balls bowled per match in the sample. */
  bowlerBallsPerMatch: 12,
  allRounderBallsPerMatch: 9,
  allRounderTopSevenShare: 0.6,
  allRounderMinBallsPerInnings: 7,
  /** Counted as a bowling option in team validation. */
  bowlingOptionBallsPerMatch: 9,
} as const;
