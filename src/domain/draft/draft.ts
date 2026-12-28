import { formatOf, type Format } from "../config/formats";
import { POSITIONS, RULES, type PositionDef } from "../config/game-config";
import { eligibilityMatrix, roleProfile, type PositionEligibility, type RoleProfile } from "../eligibility/eligibility";
import { createRng, weightedIndex, type Rng } from "../rng";
import { rollLabel, type Franchise, type SeasonPlayer, type TeamSeason } from "../types";

export type RollResolution =
  | { type: "selected"; positionId: string; playerKey: string; at: string }
  | { type: "skipped"; reason: string; at: string }
  | { type: "rerolled"; at: string };

export interface DraftRoll {
  index: number;
  franchiseId: string;
  season: number;
  teamName: string;
  rolledAt: string;
  resolution: RollResolution | null;
}

export interface DraftSelection {
  positionId: string;
  rollIndex: number;
  selectedAt: string;
  player: SeasonPlayer;
}

export type DraftStatus = "in-progress" | "complete" | "exhausted";

export interface DraftSession {
  id: string;
  /** Missing on drafts saved before formats existed (all IPL). */
  format?: Format;
  /** The name given to this team, if any. */
  name?: string;
  seed: number;
  createdAt: string;
  updatedAt: string;
  status: DraftStatus;
  rolls: DraftRoll[];
  selections: DraftSelection[];
}

export class DraftRuleError extends Error {
  constructor(
    public code:
      | "roll-pending"
      | "draft-closed"
      | "no-pending-roll"
      | "rolls-exhausted"
      | "no-rerolls-left"
      | "wrong-team-season"
      | "position-filled"
      | "unknown-position"
      | "not-eligible"
      | "duplicate-player"
      | "player-taken"
      | "overseas-limit"
      | "team-limit"
      | "skip-not-allowed",
    message: string,
  ) {
    super(message);
  }
}

export interface DraftOptions {
  format?: Format;
  name?: string;
}

export function createDraft(id: string, seed: number, now: string, { format = "ipl", name }: DraftOptions = {}): DraftSession {
  return {
    id,
    format,
    ...(name ? { name } : {}),
    seed,
    createdAt: now,
    updatedAt: now,
    status: "in-progress",
    rolls: [],
    selections: [],
  };
}

export const pendingRoll = (d: DraftSession) => d.rolls.find((r) => r.resolution === null) ?? null;
export const rerollsUsed = (d: DraftSession) => d.rolls.filter((r) => r.resolution?.type === "rerolled").length;
export const rerollsRemaining = (d: DraftSession) => Math.max(0, RULES.maxRerolls - rerollsUsed(d));
/** Draft opportunities used. A roll that was rerolled away is replaced, so it does not count. */
export const rollsUsed = (d: DraftSession) => d.rolls.length - rerollsUsed(d);
export const rollsRemaining = (d: DraftSession) => Math.max(0, RULES.maxRolls - rollsUsed(d));
export const filledPositionIds = (d: DraftSession) => new Set(d.selections.map((s) => s.positionId));
export const openPositions = (d: DraftSession, positions: PositionDef[] = POSITIONS) => {
  const filled = filledPositionIds(d);
  return positions.filter((p) => !filled.has(p.id));
};
export const isOverseas = (sp: SeasonPlayer) => sp.player.overseas === "overseas";
export const overseasCount = (d: DraftSession) => d.selections.filter((s) => isOverseas(s.player)).length;

/** True when no more overseas players fit. Always false in formats without the rule. */
const overseasFull = (d: DraftSession) => {
  const max = formatOf(d).maxOverseas;
  return max !== null && overseasCount(d) >= max;
};
/** True when the XI already has the most players it may take from this team. */
const teamFull = (d: DraftSession, franchiseId: string) => {
  const max = formatOf(d).maxPerTeam;
  return max !== null && d.selections.filter((s) => s.player.season.franchiseId === franchiseId).length >= max;
};

export function canRoll(d: DraftSession): { ok: boolean; reason?: string } {
  if (d.status !== "in-progress") return { ok: false, reason: "This draft is closed." };
  if (pendingRoll(d)) return { ok: false, reason: "Resolve the current roll first." };
  if (openPositions(d).length === 0) return { ok: false, reason: "Your XI is complete." };
  if (rollsRemaining(d) === 0) return { ok: false, reason: "No draft opportunities left." };
  return { ok: true };
}

/** What a roll lands on. */
export type RolledTeam = Pick<DraftRoll, "franchiseId" | "season" | "teamName">;

/** Pick a franchise and a season (a country has only one). Never picks a position. */
export function generateRoll(
  rng: Rng,
  franchises: Franchise[],
  teamSeasons: TeamSeason[],
  strategy: typeof RULES.rollStrategy = RULES.rollStrategy,
): RolledTeam {
  let ts: TeamSeason;
  if (strategy === "franchise-then-season") {
    const withSeasons = franchises.filter((f) => teamSeasons.some((t) => t.franchiseId === f.id));
    const f = rng.pick(withSeasons);
    const options = teamSeasons.filter((t) => t.franchiseId === f.id);
    ts = rng.pick(options);
  } else {
    ts = teamSeasons[weightedIndex(rng, teamSeasons.map(() => 1))];
  }
  return { franchiseId: ts.franchiseId, season: ts.season, teamName: ts.name };
}

function requireCanRoll(d: DraftSession) {
  const check = canRoll(d);
  if (check.ok) return;
  const code = pendingRoll(d) ? "roll-pending" : rollsRemaining(d) === 0 ? "rolls-exhausted" : "draft-closed";
  throw new DraftRuleError(code, check.reason!);
}

/** Add a roll that has already been drawn, e.g. by the server in a party draft. */
export function recordRoll(d: DraftSession, team: RolledTeam, now: string): DraftSession {
  requireCanRoll(d);
  const { franchiseId, season, teamName } = team;
  const roll: DraftRoll = { index: d.rolls.length, franchiseId, season, teamName, rolledAt: now, resolution: null };
  return { ...d, rolls: [...d.rolls, roll], updatedAt: now };
}

export function applyRoll(
  d: DraftSession,
  franchises: Franchise[],
  teamSeasons: TeamSeason[],
  now: string,
): DraftSession {
  requireCanRoll(d);
  // Roll n of a draft is reproducible from the draft seed.
  const rng = createRng((d.seed + Math.imul(d.rolls.length + 1, 0x9e3779b1)) >>> 0);
  // A country that has given all the players it may is not rolled again.
  const open = teamSeasons.filter((t) => !teamFull(d, t.franchiseId));
  return recordRoll(d, generateRoll(rng, franchises, open), now);
}

export function canReroll(d: DraftSession): { ok: boolean; reason?: string } {
  if (d.status !== "in-progress") return { ok: false, reason: "This draft is closed." };
  if (!pendingRoll(d)) return { ok: false, reason: "There is no roll to reroll." };
  if (rerollsRemaining(d) === 0) return { ok: false, reason: "No rerolls left." };
  return { ok: true };
}

/** Give up the pending roll, using one reroll. A new roll must follow. */
function discardRoll(d: DraftSession, now: string): DraftSession {
  const check = canReroll(d);
  if (!check.ok) {
    const code = d.status !== "in-progress" ? "draft-closed" : !pendingRoll(d) ? "no-pending-roll" : "no-rerolls-left";
    throw new DraftRuleError(code, check.reason!);
  }
  const roll = pendingRoll(d)!;
  const rolls = d.rolls.map((r) =>
    r.index === roll.index ? { ...r, resolution: { type: "rerolled" as const, at: now } } : r,
  );
  return { ...d, rolls };
}

/** Swap the pending roll for one that has already been drawn. */
export const recordReroll = (d: DraftSession, team: RolledTeam, now: string): DraftSession =>
  recordRoll(discardRoll(d, now), team, now);

/**
 * Swap the pending roll for a new one. The old roll stays in the history, and the
 * new one never repeats a team-season this draft has already rerolled away.
 */
export function rerollRoll(
  d: DraftSession,
  franchises: Franchise[],
  teamSeasons: TeamSeason[],
  now: string,
): DraftSession {
  const next = discardRoll(d, now);
  const discarded = next.rolls.filter((r) => r.resolution?.type === "rerolled");
  const options = teamSeasons.filter(
    (t) => !discarded.some((r) => r.franchiseId === t.franchiseId && r.season === t.season),
  );
  return applyRoll(next, franchises, options, now);
}

/**
 * Players that are off the board for this draft because someone else holds them
 * (another team in a versus draft). Keyed by player id (any season); value is shown to the user.
 */
export type BlockedPlayers = ReadonlyMap<string, string>;

export type UnavailableReason =
  | "already-selected"
  | "taken"
  | "positions-filled"
  | "no-eligible-position"
  | "overseas-limit"
  | "team-limit";

export interface PoolEntry {
  sp: SeasonPlayer;
  profile: RoleProfile;
  matrix: PositionEligibility[];
  /** Open positions this player can fill right now. */
  openEligible: PositionDef[];
  available: boolean;
  unavailableReason: UnavailableReason | null;
  unavailableText: string | null;
}

export function evaluatePool(
  d: DraftSession,
  pool: SeasonPlayer[],
  positions: PositionDef[] = POSITIONS,
  blocked?: BlockedPlayers,
): PoolEntry[] {
  const filled = filledPositionIds(d);
  const pickedPlayerIds = new Set(d.selections.map((s) => s.player.player.id));
  const noOverseas = overseasFull(d);

  return pool.map((sp) => {
    const profile = roleProfile(sp);
    const matrix = eligibilityMatrix(sp, positions);
    const eligible = matrix.filter((m) => m.eligible);
    const openEligible = eligible.filter((m) => !filled.has(m.position.id)).map((m) => m.position);

    let reason: UnavailableReason | null = null;
    let text: string | null = null;
    if (pickedPlayerIds.has(sp.player.id)) {
      const where = d.selections.find((s) => s.player.player.id === sp.player.id)!;
      reason = "already-selected";
      text = `Already in your XI (${positions.find((p) => p.id === where.positionId)?.label ?? where.positionId}).`;
    } else if (blocked?.has(sp.player.id)) {
      reason = "taken";
      text = blocked.get(sp.player.id)!;
    } else if (eligible.length === 0) {
      reason = "no-eligible-position";
      text = "Not eligible for any position in the XI.";
    } else if (openEligible.length === 0) {
      reason = "positions-filled";
      text = `Only eligible for ${eligible.map((m) => m.position.label).join(", ")} — already filled.`;
    } else if (isOverseas(sp) && noOverseas) {
      reason = "overseas-limit";
      text = `Overseas limit of ${formatOf(d).maxOverseas} reached.`;
    } else if (teamFull(d, sp.season.franchiseId)) {
      reason = "team-limit";
      text = `Limit of ${formatOf(d).maxPerTeam} players from ${sp.season.teamName} reached.`;
    }
    return { sp, profile, matrix, openEligible, available: reason === null, unavailableReason: reason, unavailableText: text };
  });
}

export function selectPlayer(
  d: DraftSession,
  sp: SeasonPlayer,
  positionId: string,
  now: string,
  positions: PositionDef[] = POSITIONS,
  blocked?: BlockedPlayers,
): DraftSession {
  if (d.status !== "in-progress") throw new DraftRuleError("draft-closed", "This draft is closed.");
  const roll = pendingRoll(d);
  if (!roll) throw new DraftRuleError("no-pending-roll", "Roll first.");
  if (sp.season.franchiseId !== roll.franchiseId || sp.season.season !== roll.season)
    throw new DraftRuleError("wrong-team-season", `Players must come from ${rollLabel(roll)}.`);
  const position = positions.find((p) => p.id === positionId);
  if (!position) throw new DraftRuleError("unknown-position", `Unknown position ${positionId}.`);
  if (filledPositionIds(d).has(positionId)) throw new DraftRuleError("position-filled", `${position.label} is already filled.`);
  if (d.selections.some((s) => s.player.player.id === sp.player.id))
    throw new DraftRuleError("duplicate-player", "That player is already in your XI.");
  if (blocked?.has(sp.player.id)) throw new DraftRuleError("player-taken", blocked.get(sp.player.id)!);
  const elig = eligibilityMatrix(sp, positions).find((e) => e.position.id === positionId)!;
  if (!elig.eligible) throw new DraftRuleError("not-eligible", `Not eligible for ${position.label}: ${elig.reason}.`);
  if (isOverseas(sp) && overseasFull(d))
    throw new DraftRuleError("overseas-limit", `Overseas limit of ${formatOf(d).maxOverseas} reached.`);
  if (teamFull(d, sp.season.franchiseId))
    throw new DraftRuleError("team-limit", `Limit of ${formatOf(d).maxPerTeam} players from ${sp.season.teamName} reached.`);

  const selections = [...d.selections, { positionId, rollIndex: roll.index, selectedAt: now, player: sp }];
  const rolls = d.rolls.map((r) =>
    r.index === roll.index ? { ...r, resolution: { type: "selected" as const, positionId, playerKey: sp.key, at: now } } : r,
  );
  const complete = selections.length === positions.length;
  return { ...d, rolls, selections, updatedAt: now, status: complete ? "complete" : exhaustedOr(d, rolls, selections, positions) };
}

function exhaustedOr(d: DraftSession, rolls: DraftRoll[], selections: DraftSelection[], positions: PositionDef[]): DraftStatus {
  return rollsRemaining({ ...d, rolls }) === 0 && selections.length < positions.length ? "exhausted" : d.status;
}

export function canSkip(d: DraftSession, entries: PoolEntry[]): { ok: boolean; reason: string } {
  if (!pendingRoll(d)) return { ok: false, reason: "There is no roll to skip." };
  const anyAvailable = entries.some((e) => e.available);
  if (!anyAvailable && RULES.allowSkipWhenNoEligible)
    return { ok: true, reason: "No eligible players remain for your open positions." };
  if (anyAvailable && RULES.allowVoluntarySkip) return { ok: true, reason: "Skipped by choice." };
  return { ok: false, reason: "Eligible players are available — this roll must be used." };
}

export function skipRoll(d: DraftSession, entries: PoolEntry[], now: string, positions: PositionDef[] = POSITIONS): DraftSession {
  const check = canSkip(d, entries);
  if (!check.ok) throw new DraftRuleError("skip-not-allowed", check.reason);
  const roll = pendingRoll(d)!;
  const rolls = d.rolls.map((r) =>
    r.index === roll.index ? { ...r, resolution: { type: "skipped" as const, reason: check.reason, at: now } } : r,
  );
  return { ...d, rolls, updatedAt: now, status: exhaustedOr(d, rolls, d.selections, positions) };
}

