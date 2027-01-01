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
  /** Default batting order slot (1-based), used to list an XI in batting order. */
  battingOrder: number;
}

export const POSITIONS: PositionDef[] = [
  { id: "opener-1", label: "Opening Batter 1", short: "OPN", requirement: "opener", battingOrder: 1 },
  { id: "opener-2", label: "Opening Batter 2", short: "OPN", requirement: "opener", battingOrder: 2 },
  { id: "top-order", label: "Top-order Batter", short: "TOP", requirement: "topOrder", battingOrder: 3 },
  { id: "middle-order", label: "Middle-order Batter", short: "MID", requirement: "middleOrder", battingOrder: 4 },
  { id: "finisher", label: "Finisher", short: "FIN", requirement: "finisher", battingOrder: 6 },
  { id: "all-rounder", label: "All-rounder", short: "AR", requirement: "allRounder", battingOrder: 7 },
  { id: "wicketkeeper", label: "Wicketkeeper", short: "WK", requirement: "wicketkeeper", battingOrder: 5 },
  { id: "fast-1", label: "Fast Bowler 1", short: "PACE", requirement: "paceBowler", battingOrder: 8 },
  { id: "fast-2", label: "Fast Bowler 2", short: "PACE", requirement: "paceBowler", battingOrder: 10 },
  { id: "spinner", label: "Spinner", short: "SPIN", requirement: "spinBowler", battingOrder: 9 },
  { id: "bowler", label: "Bowler", short: "BOWL", requirement: "bowler", battingOrder: 11 },
];

/** Without the number that tells two places for the same job apart. */
export const positionName = (p: PositionDef) => p.label.replace(/ \d$/, "");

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

/** How many teams can play in one versus or party draft. */
export const VERSUS = { minTeams: 2, maxTeams: 6 } as const;

/** Party mode: everyone on their own phone. See `src/domain/party/`. */
export const PARTY = {
  /** Time for a whole turn. In a draft that is rolling and choosing. */
  turnSeconds: [30, 60, 120, 300],
  defaultTurnSeconds: 60,
  /** The clock waits this long at the start of a turn, while word of it reaches the next phone. */
  handoverSeconds: 3,
  /** The toss that shows everyone who starts. The first turn's clock waits for it. */
  tossSeconds: 4,
  /** The clock stops this long for each roll, while the names spin and the players load. */
  rollSeconds: 3,
  /** A player who has stopped responding only holds the others up this long. */
  awaySeconds: 5,
  /** How long the turned-over cards stay up in Trump Cards before the next round is dealt. */
  revealSeconds: 20,
  codeLength: 5,
  /** Rooms are deleted this many calendar days after they were opened. */
  keepDays: 2,
} as const;

/** Trump Cards: see `src/domain/trumps/`. */
export const TRUMPS = {
  minPlayers: 2,
  maxPlayers: 4,
  /** Calls each player makes in the main game: the usual lengths, and the limits for any other. */
  callOptions: [3, 5, 7, 9],
  defaultCalls: 5,
  minCalls: 1,
  /** Four players then use 192 of the 200 cards. */
  maxCalls: 12,
  maxSuperOvers: 3,
  /** Cards are dealt from this many of the most experienced players. */
  poolSize: 200,
  /** Batting rates need this many innings and bowling rates this many balls, or the card shows a dash. */
  minInnings: 10,
  minBallsBowled: 120,
} as const;

/** Card Clash: see `src/domain/clash/`. It is dealt from the same cards as Trump Cards. */
export const CLASH = {
  minPlayers: 2,
  maxPlayers: 6,
  /** Cards in each hand, and so rounds in the main game: the usual sizes, and the limits for any other. */
  handOptions: [7, 9, 11],
  defaultHand: 7,
  minHand: 7,
  /** Six players then use 120 of the 200 cards. */
  maxHand: 20,
  /** In Ring Clash, which has 147 wrestlers. Six players then use 84. */
  maxRingHand: 14,
  maxSuperOvers: 3,
  /** In a party everyone chooses at once, so this is for a whole round. */
  roundSeconds: [20, 30, 45, 60],
  defaultRoundSeconds: 30,
  /** A card that was on its way when the clock ran out still counts this much later. */
  graceMs: 800,
} as const;

/** Noughts & Crosses: see `src/domain/noughts/`. */
export const NOUGHTS = {
  steals: 1,
  /** Every square has at least this many answers. Later numbers are fallbacks. */
  minAnswers: [6, 3, 1],
  /** Wrong answers and passes in a row, by both sides together, that end a stuck match. */
  maxBlankTurns: 6,
} as const;

/** Who Am I?: see `src/domain/whoami/`. */
export const WHOAMI = {
  minPlayers: 2,
  maxPlayers: 6,
  /** Clues in a round. A right answer is worth this many points on the first clue and 1 on the last. */
  clues: 6,
  clueSeconds: [5, 8, 12],
  defaultClueSeconds: 8,
  roundOptions: [5, 10, 15],
  defaultRounds: 10,
  /** To name the player after buzzing. */
  answerSeconds: 15,
  /** After a wrong answer, the next clue waits at least this long. */
  resumeSeconds: 3,
  /** How long the answer stays up before the next round. */
  revealSeconds: 6,
  /** Mystery players are the most experienced in the format. */
  poolSize: 150,
} as const;

/** Auction Room: see `src/domain/auction/`. Money is in crores. */
export const AUCTION = {
  minPlayers: 2,
  maxPlayers: 6,
  purse: 100,
  basePrice: 0.25,
  /** Every bid is a multiple of this: 25 lakh. A quarter adds up exactly, which a tenth would not. */
  bidStep: 0.25,
  /** Players each side buys. Eleven of them make the final XI. */
  squadSize: 15,
  /** Time to pick the final XI once the buying is over. */
  chooseSeconds: 90,
  /** Time for the first bid on a player. */
  lotSeconds: [10, 15, 20],
  defaultLotSeconds: 15,
  /** Every bid leaves at least this long for someone to answer it. */
  answerSeconds: 6,
  /** How long a sale stays up before the next player. */
  soldSeconds: 3,
  /** A bid that was on its way when the clock ran out still counts this much later. */
  graceMs: 800,
  /** Only players with enough matches in the season (IPL) or the career come up. */
  minSeasonMatches: 7,
  minCareerMatches: 20,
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
