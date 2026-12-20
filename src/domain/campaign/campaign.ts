import { POSITIONS, RULES, type PositionDef } from "../config/game-config";
import type { DraftSelection, DraftSession } from "../draft/draft";
import { checkRequirement } from "../eligibility/eligibility";
import { rateSeasonPlayer, teamStrength, type TeamStrength } from "../rating/rating";
import { createRng, hashSeed, weightedIndex } from "../rng";
import { orderByHistory, orderDraftedXI, toSimTeam } from "../simulation/build";
import { simulateMatch } from "../simulation/engine";
import type { MatchResult, Pitch, Venue } from "../simulation/types";
import { validateTeam } from "../team/validation";
import type { Franchise, SeasonContext, SeasonPlayer, TeamSeason } from "../types";

export interface OpponentTeam {
  franchiseId: string;
  season: number;
  name: string;
  short: string;
  color: string;
  /** Historical record of this team-season (real). */
  record: { matches: number; wins: number };
  /** Hypothetical best XI chosen from players who actually played for this team-season. */
  players: SeasonPlayer[];
  strength: TeamStrength;
}

export type FixtureStatus = "upcoming" | "won" | "lost" | "not-played";

export interface Fixture {
  matchNo: number;
  opponent: OpponentTeam;
  venue: Venue;
  pitch: Pitch;
  seed: number;
  status: FixtureStatus;
  result: MatchResult | null;
  playedAt: string | null;
}

export type CampaignStatus = "in-progress" | "perfect" | "ended" | "abandoned";

export interface Campaign {
  id: string;
  draftId: string;
  teamName: string;
  createdAt: string;
  updatedAt: string;
  seed: number;
  status: CampaignStatus;
  xi: DraftSelection[];
  reference: SeasonContext;
  fixtures: Fixture[];
}

// ----------------------------------------------------------------- opponent XI

/**
 * Pick a hypothetical best XI for a historical team-season using the same
 * position model as the player's draft. Positions with the fewest candidates
 * are filled first. Regulars (more matches) are preferred.
 */
export function selectBestXI(squad: SeasonPlayer[], positions: PositionDef[] = POSITIONS): SeasonPlayer[] {
  const score = (sp: SeasonPlayer) => rateSeasonPlayer(sp).overall * Math.sqrt(Math.min(1, sp.season.matches / 8));
  const candidates = new Map(
    positions.map((pos) => [pos.id, squad.filter((sp) => checkRequirement(sp, pos.requirement).met)]),
  );
  const order = [...positions].sort((a, b) => candidates.get(a.id)!.length - candidates.get(b.id)!.length);
  const chosen: SeasonPlayer[] = [];
  const overseasCount = () => chosen.filter((c) => c.player.overseas === "overseas").length;
  const allowed = (sp: SeasonPlayer) =>
    !chosen.some((c) => c.player.id === sp.player.id) &&
    (sp.player.overseas !== "overseas" || overseasCount() < RULES.maxOverseas);

  for (const pos of order) {
    const pick = candidates.get(pos.id)!.filter(allowed).sort((a, b) => score(b) - score(a))[0];
    if (pick) chosen.push(pick);
  }
  // Fill any position nobody qualified for with the best remaining regular.
  const rest = squad.filter(allowed).sort((a, b) => score(b) - score(a));
  while (chosen.length < positions.length && rest.length) {
    const next = rest.shift()!;
    if (allowed(next)) chosen.push(next);
  }
  return orderByHistory(chosen);
}

export interface TeamSeasonSquad {
  teamSeason: TeamSeason;
  franchise: Franchise;
  squad: SeasonPlayer[];
}

export function buildOpponent(t: TeamSeasonSquad): OpponentTeam {
  const players = selectBestXI(t.squad);
  return {
    franchiseId: t.franchise.id,
    season: t.teamSeason.season,
    name: t.teamSeason.name,
    short: t.franchise.short,
    color: t.franchise.primary,
    record: { matches: t.teamSeason.matches, wins: t.teamSeason.wins },
    players,
    strength: teamStrength(players),
  };
}

/**
 * Choose 14 distinct historical team-seasons with rising difficulty:
 * early fixtures come from the middle of the field, the run-in from the strongest sides.
 */
export function generateOpponents(all: OpponentTeam[], seed: number, count: number = RULES.campaignMatches): OpponentTeam[] {
  const rng = createRng(hashSeed("opponents", seed));
  const sorted = [...all].sort((a, b) => a.strength.overall - b.strength.overall);
  const band = (lo: number, hi: number) => sorted.slice(Math.floor(lo * sorted.length), Math.ceil(hi * sorted.length));
  const tiers = [
    { n: Math.round(count * 0.36), pool: band(0.25, 0.65) },
    { n: Math.round(count * 0.36), pool: band(0.5, 0.88) },
    { n: 0, pool: band(0.8, 1) },
  ];
  tiers[2].n = count - tiers[0].n - tiers[1].n;
  const picked: OpponentTeam[] = [];
  const key = (o: OpponentTeam) => `${o.franchiseId}:${o.season}`;
  for (const tier of tiers) {
    const pool = tier.pool.filter((o) => !picked.some((p) => key(p) === key(o)));
    for (let i = 0; i < tier.n && pool.length; i++) {
      const last = picked[picked.length - 1];
      const options = pool.filter((o) => !last || o.franchiseId !== last.franchiseId);
      const from = options.length ? options : pool;
      const choice = from[weightedIndex(rng, from.map(() => 1))];
      picked.push(choice);
      pool.splice(pool.indexOf(choice), 1);
    }
  }
  // Within each tier the order is random; keep tiers ascending.
  return picked;
}

// ----------------------------------------------------------------- campaign lifecycle

const PITCHES: Pitch[] = ["balanced", "flat", "slow", "green"];
const PITCH_WEIGHTS = [0.4, 0.3, 0.15, 0.15];

export class CampaignRuleError extends Error {}

export function createCampaign(args: {
  id: string;
  draft: DraftSession;
  teamName: string;
  opponents: OpponentTeam[];
  reference: SeasonContext;
  seed: number;
  now: string;
}): Campaign {
  const { draft, opponents, seed, now } = args;
  if (draft.status !== "complete") throw new CampaignRuleError("Complete all 11 positions before starting the campaign.");
  const validation = validateTeam(draft.selections);
  if (!validation.valid) throw new CampaignRuleError("Your XI does not pass team validation.");
  if (opponents.length !== RULES.campaignMatches) throw new CampaignRuleError("Fixture list is incomplete.");

  const rng = createRng(hashSeed("fixtures", seed));
  const fixtures: Fixture[] = opponents.map((opponent, i) => ({
    matchNo: i + 1,
    opponent,
    venue: i % 2 === 0 ? "home" : "away",
    pitch: PITCHES[weightedIndex(rng, PITCH_WEIGHTS)],
    seed: hashSeed("match", seed, i + 1),
    status: "upcoming",
    result: null,
    playedAt: null,
  }));
  return {
    id: args.id,
    draftId: draft.id,
    teamName: args.teamName,
    createdAt: now,
    updatedAt: now,
    seed,
    status: "in-progress",
    xi: draft.selections,
    reference: args.reference,
    fixtures,
  };
}

export const nextFixture = (c: Campaign) =>
  c.status === "in-progress" ? (c.fixtures.find((f) => f.status === "upcoming") ?? null) : null;

/** Re-run a fixture from its stored seed. Same inputs always give the same scorecard. */
export function simulateFixture(c: Campaign, f: Fixture): MatchResult {
  const teamA = toSimTeam(c.teamName, "XI", "#D6AD68", orderDraftedXI(c.xi));
  const teamB = toSimTeam(f.opponent.name, f.opponent.short, f.opponent.color, f.opponent.players);
  return simulateMatch({ seed: f.seed, pitch: f.pitch, venue: f.venue, reference: c.reference, teamA, teamB });
}

export function playNextMatch(c: Campaign, now: string): Campaign {
  const f = nextFixture(c);
  if (!f) throw new CampaignRuleError("No match left to play in this campaign.");
  const result = simulateFixture(c, f);
  const won = result.winner === "A";
  let fixtures = c.fixtures.map((x) =>
    x.matchNo === f.matchNo ? { ...x, result, status: (won ? "won" : "lost") as FixtureStatus, playedAt: now } : x,
  );
  let status: CampaignStatus = c.status;
  if (!won) {
    status = "ended";
    fixtures = fixtures.map((x) => (x.status === "upcoming" ? { ...x, status: "not-played" as FixtureStatus } : x));
  } else if (fixtures.every((x) => x.status === "won")) {
    status = "perfect";
  }
  return { ...c, fixtures, status, updatedAt: now };
}

export function abandonCampaign(c: Campaign, now: string): Campaign {
  return { ...c, status: "abandoned", updatedAt: now };
}

export function campaignRecord(c: Campaign) {
  const played = c.fixtures.filter((f) => f.result);
  const wins = played.filter((f) => f.status === "won").length;
  const losses = played.filter((f) => f.status === "lost").length;
  let streak = 0;
  for (const f of played) streak = f.status === "won" ? streak + 1 : 0;
  return { played: played.length, wins, losses, streak, remaining: c.fixtures.length - played.length };
}
