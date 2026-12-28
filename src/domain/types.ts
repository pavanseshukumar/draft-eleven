/**
 * Core domain models for Gully Club.
 *
 * These types mirror `data/processed/*_dataset.json`, produced by
 * `scripts/data/build_dataset.py` (IPL) and `build_international.py` (ODI, Test, T20). Statistics are always derived from source
 * data; `null` means the source could not supply the value.
 */

import type { Format } from "./config/formats";

export type BowlingType = "pace" | "spin";
export type OverseasStatus = "overseas" | "domestic" | "uncapped";
export type Phase = "pp" | "mid" | "death";
/** [runs, balls] for a match phase. */
export type PhaseSplit = Record<Phase, [number, number]>;

export interface BattingStats {
  inns: number;
  runs: number;
  balls: number;
  no: number;
  avg: number | null;
  sr: number | null;
  hs: number | null;
  hsNo: boolean | null;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  ducks: number;
  /** Innings count by order of arrival at the crease, index 0 = No. 1. */
  pos: number[];
  phase: PhaseSplit;
}

/**
 * Batting shown for a season or career. Career totals taken from Wikipedia have no innings or
 * balls faced, and no fours, sixes or strike rate when too few of the matches were recorded.
 */
export type BattingLine = Omit<BattingStats, "inns" | "no" | "balls" | "fours" | "sixes" | "ducks"> & {
  [K in "inns" | "no" | "balls" | "fours" | "sixes" | "ducks"]: number | null;
} & {
  /** Dismissals. Set only when innings are missing. */
  outs?: number;
};

export interface BowlingStats {
  inns: number;
  balls: number;
  overs: string;
  runs: number;
  wkts: number;
  avg: number | null;
  econ: number | null;
  sr: number | null;
  best: string | null;
  maidens: number;
  dots: number;
  fourW: number;
  fiveW: number;
  phase: PhaseSplit;
}

/** Bowling shown for a season or career. Totals taken from Wikipedia lack some of the detail. */
export type BowlingLine = Omit<BowlingStats, "inns" | "runs" | "maidens" | "dots" | "fourW"> & {
  [K in "inns" | "runs" | "maidens" | "dots" | "fourW"]: number | null;
};

export interface FieldingStats {
  ct: number;
  st: number;
  ro: number;
}

export interface StatLine {
  matches: number;
  bat: BattingLine;
  bowl: BowlingLine;
  fld: FieldingStats;
  /** Set when the totals above come from Wikipedia: the part of the career recorded ball by ball. */
  recorded?: { matches: number; bat: BattingStats; bowl: BowlingStats };
}

/** The ball-by-ball record behind a line, for anything totals cannot tell: positions, balls faced, phases. */
export const recordedPart = (line: StatLine) =>
  line.recorded ?? (line as { matches: number; bat: BattingStats; bowl: BowlingStats });

export interface Player {
  id: string;
  name: string;
  fullName: string | null;
  cricinfoId: string | null;
  country: string | null;
  overseas: OverseasStatus;
  nationalitySource: string | null;
  nationalityVerified: boolean;
  bowlingType: BowlingType | null;
  bowlingStyle: string | null;
  bowlingTypeSource: string | null;
  bowlingTypeVerified: boolean;
  wicketkeeper: boolean;
  wicketkeeperSource: string | null;
  career: StatLine;
}

/** The season number of records that cover a whole career (the international formats). */
export const CAREER_SEASON = 0;

export interface PlayerSeason extends StatLine {
  playerId: string;
  /** Calendar year, or `CAREER_SEASON`. */
  season: number;
  /** Career records only: matches played in each calendar year. */
  years?: Record<string, number>;
  /** First and last year of the career, when `years` covers only part of it. */
  span?: [number, number];
  /** The article and revision that career totals were taken from. */
  wikipedia?: { title: string; revision: number };
  franchiseId: string;
  teamName: string;
}

export interface Franchise {
  id: string;
  short: string;
  primary: string;
  secondary: string;
  names: { from: number; name: string }[];
  seasons: number[];
}

export interface TeamSeason {
  franchiseId: string;
  season: number;
  name: string;
  matches: number;
  wins: number;
  losses: number;
  noResult: number;
  players: number;
}

/** What can be rolled in one format. */
export interface RollOptions {
  franchises: Franchise[];
  teamSeasons: TeamSeason[];
}

/** League-wide rates for one season, used to compare players across eras. */
export interface SeasonContext {
  runsPerOver: number;
  batStrikeRate: number;
  batAverage: number;
  fourPerBall: number;
  sixPerBall: number;
  economy: number;
  bowlStrikeRate: number;
  extrasPerBall: number;
}

export interface DataSource {
  name: string;
  url: string;
  license: string;
  use: string;
}

export interface Dataset {
  meta: {
    kind: "historical" | "demo";
    /** Missing in the IPL and demo datasets. */
    format?: Format;
    /** First and last year covered. International datasets only. */
    years?: [number, number];
    generatedAt: string;
    seasons: number[];
    seasonContext: Record<string, SeasonContext>;
    counts: Record<string, number>;
    sources: DataSource[];
  };
  franchises: Franchise[];
  teamSeasons: TeamSeason[];
  /** International files leave out `career`: it is the same as the player's record for their country. */
  players: (Omit<Player, "career"> & { career?: StatLine })[];
  playerSeasons: PlayerSeason[];
}

/**
 * The unit that is drafted: a player as they were for one franchise in one season, or
 * their whole career for one country in the international formats.
 * Snapshotted into drafts so a saved game never depends on the dataset changing.
 */
export interface SeasonPlayer {
  key: string; // `${playerId}:${franchiseId}:${season}`
  /** Missing on players saved before formats existed (all IPL). */
  format?: Format;
  player: Player;
  season: PlayerSeason;
  /** League rates in this season. */
  context: SeasonContext;
  /** League rates averaged over the seasons this player appeared in. */
  careerContext: SeasonContext;
}

export const seasonPlayerKey = (playerId: string, franchiseId: string, season: number) =>
  `${playerId}:${franchiseId}:${season}`;

export const displayName = (p: Pick<Player, "name" | "fullName">) => p.fullName ?? p.name;

/** "Mumbai Indians 2020", or just "India" when there is no season. */
export const rollLabel = (r: { teamName: string; season: number }) =>
  r.season === CAREER_SEASON ? r.teamName : `${r.teamName} ${r.season}`;

/** The years a record covers: "2020", or "2008–2024" for a career. */
export function periodLabel(ps: Pick<PlayerSeason, "season" | "years" | "span">): string {
  if (ps.season !== CAREER_SEASON) return String(ps.season);
  const years = Object.keys(ps.years ?? {}).map(Number);
  if (!years.length) return "";
  const [from, to] = ps.span ?? [Math.min(...years), Math.max(...years)];
  return from === to ? String(from) : `${from}–${to}`;
}

/** "Mumbai Indians 2020" or "India 2008–2024". */
export const recordLabel = (ps: Pick<PlayerSeason, "teamName" | "season" | "years" | "span">) =>
  `${ps.teamName} ${periodLabel(ps)}`.trim();
