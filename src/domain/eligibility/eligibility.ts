import { formatOf } from "../config/formats";
import {
  POSITIONS,
  REQUIREMENT_LABELS,
  type PositionDef,
  type PositionRequirement,
} from "../config/game-config";
import { recordedPart, type BattingStats, type BowlingLine, type SeasonPlayer } from "../types";

/**
 * Role profile computed from historical data. Season data is used when the
 * sample is large enough, otherwise the player's career is used (international
 * records are always whole careers). Thresholds depend on the format. Every
 * number here is traceable to source statistics: batting roles to ball-by-ball records, and
 * overs per match to career totals.
 */
export interface RoleProfile {
  battedInSeason: boolean;
  bowledInSeason: boolean;
  battingSample: "season" | "career";
  bowlingSample: "season" | "career";
  openerShare: number;
  topOrderShare: number;
  middleOrderShare: number;
  finisherShare: number;
  topSevenShare: number;
  averagePosition: number | null;
  ballsPerInnings: number;
  strikeRate: number | null;
  ballsPerMatch: number;
  isWicketkeeper: boolean;
  bowlingType: "pace" | "spin" | null;
  isGenuineBowler: boolean;
  isBowlingOption: boolean;
  primaryRole: PrimaryRole;
  secondaryRole: string | null;
}

export type PrimaryRole = "Batter" | "Wicketkeeper-Batter" | "All-rounder" | "Bowler";

function share(pos: number[], from: number, to: number): number {
  const total = pos.reduce((s, n) => s + n, 0);
  if (!total) return 0;
  let sum = 0;
  for (let i = from - 1; i <= to - 1 && i < pos.length; i++) sum += pos[i];
  return sum / total;
}

function averagePosition(pos: number[]): number | null {
  const total = pos.reduce((s, n) => s + n, 0);
  if (!total) return null;
  return pos.reduce((s, n, i) => s + n * (i + 1), 0) / total;
}

export function roleProfile(sp: SeasonPlayer): RoleProfile {
  const { season, player } = sp;
  const ELIGIBILITY = formatOf(sp).eligibility;
  const [seasonBat, careerBat] = [recordedPart(season).bat, recordedPart(player.career).bat];
  const useSeasonBat = seasonBat.inns >= ELIGIBILITY.minSeasonInningsForSample;
  const bat: BattingStats = useSeasonBat ? seasonBat : careerBat;
  const useSeasonBowl = season.bowl.balls >= ELIGIBILITY.minSeasonBallsForBowlingSample;
  const bowl: BowlingLine = useSeasonBowl ? season.bowl : player.career.bowl;
  const bowlMatches = useSeasonBowl ? season.matches : player.career.matches;

  const ballsPerMatch = bowlMatches ? bowl.balls / bowlMatches : 0;
  const bowledInSeason = season.bowl.balls > 0;
  const isGenuineBowler = bowledInSeason && ballsPerMatch >= ELIGIBILITY.bowlerBallsPerMatch;
  const isBowlingOption = bowledInSeason && ballsPerMatch >= ELIGIBILITY.bowlingOptionBallsPerMatch;
  const ballsPerInnings = bat.inns ? bat.balls / bat.inns : 0;
  const topSevenShare = share(bat.pos, 1, 7);

  const profile: RoleProfile = {
    battedInSeason: seasonBat.inns > 0,
    bowledInSeason,
    battingSample: useSeasonBat ? "season" : "career",
    bowlingSample: useSeasonBowl ? "season" : "career",
    openerShare: share(bat.pos, 1, 2),
    topOrderShare: share(bat.pos, 1, 4),
    middleOrderShare: share(bat.pos, 3, 6),
    finisherShare: share(bat.pos, 5, 8),
    topSevenShare,
    averagePosition: averagePosition(bat.pos),
    ballsPerInnings,
    strikeRate: bat.balls >= ELIGIBILITY.finisherMinBalls ? (bat.runs * 100) / bat.balls : null,
    ballsPerMatch,
    isWicketkeeper: player.wicketkeeper,
    bowlingType: player.bowlingType,
    isGenuineBowler,
    isBowlingOption,
    primaryRole: "Batter",
    secondaryRole: null,
  };
  profile.primaryRole = primaryRoleOf(sp, profile);
  profile.secondaryRole = secondaryRoleOf(profile, formatOf(sp).eligibility.openerShare);
  return profile;
}

function primaryRoleOf(sp: SeasonPlayer, p: RoleProfile): PrimaryRole {
  const ELIGIBILITY = formatOf(sp).eligibility;
  if (p.isWicketkeeper) return "Wicketkeeper-Batter";
  const batsSeriously =
    p.topSevenShare >= ELIGIBILITY.allRounderTopSevenShare &&
    p.ballsPerInnings >= ELIGIBILITY.allRounderMinBallsPerInnings;
  if (p.ballsPerMatch >= ELIGIBILITY.allRounderBallsPerMatch && batsSeriously) return "All-rounder";
  if (p.ballsPerMatch >= ELIGIBILITY.bowlerBallsPerMatch) return "Bowler";
  // Season-level bowlers who did not bat at all are still bowlers.
  if (!p.battedInSeason && sp.season.bowl.balls > 0) return "Bowler";
  return "Batter";
}

function secondaryRoleOf(p: RoleProfile, openerShare: number): string | null {
  const type = p.bowlingType === "pace" ? "pace" : p.bowlingType === "spin" ? "spin" : "bowling";
  if (p.primaryRole === "Bowler") {
    return p.bowlingType ? `${p.bowlingType === "pace" ? "Pace" : "Spin"} bowler` : "Bowling type unverified";
  }
  if (p.primaryRole === "All-rounder") return p.bowlingType ? `Bats & bowls ${type}` : "Bats & bowls";
  if (p.bowledInSeason && p.ballsPerMatch >= 3) return `Part-time ${type}`;
  if (p.openerShare >= openerShare) return "Opener";
  return null;
}

export interface RequirementCheck {
  met: boolean;
  /** Human-readable reason, shown when not met. */
  reason: string;
}

export function checkRequirement(sp: SeasonPlayer, req: PositionRequirement, p = roleProfile(sp)): RequirementCheck {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const format = formatOf(sp);
  const ELIGIBILITY = format.eligibility;
  /** "in 2020", or "in ODIs" for a career record. */
  const when = format.hasSeasons ? `in ${sp.season.season}` : `in ${format.plural}`;
  const sample = !format.hasSeasons || p.battingSample === "season" ? when : `across their ${format.careerLabel}`;
  const noBat: RequirementCheck = { met: false, reason: `Did not bat for ${sp.season.teamName} ${when}` };
  switch (req) {
    case "opener":
      if (!p.battedInSeason) return noBat;
      return p.openerShare >= ELIGIBILITY.openerShare
        ? { met: true, reason: `Opened in ${pct(p.openerShare)} of innings ${sample}` }
        : { met: false, reason: `Opened in only ${pct(p.openerShare)} of innings ${sample}` };
    case "topOrder":
      if (!p.battedInSeason) return noBat;
      return p.topOrderShare >= ELIGIBILITY.topOrderShare
        ? { met: true, reason: `Batted in the top four in ${pct(p.topOrderShare)} of innings ${sample}` }
        : { met: false, reason: `Top-four share only ${pct(p.topOrderShare)} ${sample}` };
    case "middleOrder":
      if (!p.battedInSeason) return noBat;
      return p.middleOrderShare >= ELIGIBILITY.middleOrderShare
        ? { met: true, reason: `Batted at 3–6 in ${pct(p.middleOrderShare)} of innings ${sample}` }
        : { met: false, reason: `Batted at 3–6 in only ${pct(p.middleOrderShare)} of innings ${sample}` };
    case "finisher": {
      if (!p.battedInSeason) return noBat;
      if (p.finisherShare < ELIGIBILITY.finisherShare)
        return { met: false, reason: `Batted at 5–8 in only ${pct(p.finisherShare)} of innings ${sample}` };
      if (p.strikeRate === null)
        return { met: false, reason: `Too few balls faced to establish a strike rate ${sample}` };
      return p.strikeRate >= ELIGIBILITY.finisherMinStrikeRate
        ? { met: true, reason: `Lower-middle order, strike rate ${p.strikeRate.toFixed(1)}` }
        : { met: false, reason: `Strike rate ${p.strikeRate.toFixed(1)} is below ${ELIGIBILITY.finisherMinStrikeRate}` };
    }
    case "allRounder": {
      if (!p.bowledInSeason) return { met: false, reason: `Did not bowl ${when}` };
      if (p.ballsPerMatch < ELIGIBILITY.allRounderBallsPerMatch)
        return { met: false, reason: `Bowled only ${(p.ballsPerMatch / 6).toFixed(1)} overs per match` };
      if (p.topSevenShare < ELIGIBILITY.allRounderTopSevenShare || p.ballsPerInnings < ELIGIBILITY.allRounderMinBallsPerInnings)
        return { met: false, reason: "Did not bat regularly in the top seven" };
      return { met: true, reason: `${(p.ballsPerMatch / 6).toFixed(1)} overs per match and a top-seven batter` };
    }
    case "wicketkeeper":
      return p.isWicketkeeper
        ? { met: true, reason: sp.player.wicketkeeperSource === "cricsheet-stumpings" ? "Recorded stumpings" : "Recorded as a wicketkeeper" }
        : { met: false, reason: "No record of wicketkeeping" };
    case "paceBowler":
    case "spinBowler": {
      const want = req === "paceBowler" ? "pace" : "spin";
      if (!p.isGenuineBowler)
        return { met: false, reason: p.bowledInSeason ? `Bowled only ${(p.ballsPerMatch / 6).toFixed(1)} overs per match` : `Did not bowl ${when}` };
      if (p.bowlingType === null) return { met: false, reason: "Bowling type (pace/spin) not available in the data" };
      return p.bowlingType === want
        ? { met: true, reason: `${want === "pace" ? "Pace" : "Spin"} bowler, ${(p.ballsPerMatch / 6).toFixed(1)} overs per match` }
        : { met: false, reason: `Bowls ${p.bowlingType}, not ${want}` };
    }
    case "bowler":
      if (!p.isGenuineBowler)
        return { met: false, reason: p.bowledInSeason ? `Bowled only ${(p.ballsPerMatch / 6).toFixed(1)} overs per match` : `Did not bowl ${when}` };
      return { met: true, reason: `${(p.ballsPerMatch / 6).toFixed(1)} overs per match` };
  }
}

export interface PositionEligibility {
  position: PositionDef;
  eligible: boolean;
  reason: string;
}

/** Eligibility against every position in the configuration, regardless of whether it is filled. */
export function eligibilityMatrix(sp: SeasonPlayer, positions: PositionDef[] = POSITIONS): PositionEligibility[] {
  const profile = roleProfile(sp);
  return positions.map((position) => {
    const check = checkRequirement(sp, position.requirement, profile);
    return { position, eligible: check.met, reason: check.reason };
  });
}

export function eligiblePositionIds(sp: SeasonPlayer, positions: PositionDef[] = POSITIONS): string[] {
  return eligibilityMatrix(sp, positions)
    .filter((e) => e.eligible)
    .map((e) => e.position.id);
}

export { REQUIREMENT_LABELS };
