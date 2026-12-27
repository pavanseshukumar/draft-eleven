/**
 * Versus snake draft. Two to six teams ("sides") share one device and take turns; each
 * turn is one ROLL (franchise + season, or a country) resolved by the side on the clock. Turn order
 * snakes: A, B, C, C, B, A, A, … Each side fills its own eleven positions under the normal
 * draft rules, including its own rerolls, and a player drafted by any side (any season) is
 * off the board for everyone. When every side is done, the highest team rating wins.
 */
import type { Format } from "../config/formats";
import { POSITIONS, VERSUS } from "../config/game-config";
import {
  applyRoll,
  canSkip,
  createDraft,
  evaluatePool,
  pendingRoll,
  rerollRoll,
  selectPlayer,
  skipRoll,
  type BlockedPlayers,
  type DraftSession,
  type PoolEntry,
} from "../draft/draft";
import { rateSeasonPlayer, teamStrength, type TeamStrength } from "../rating/rating";
import { hashSeed } from "../rng";
import { recordLabel, type Franchise, type SeasonPlayer, type TeamSeason } from "../types";

/** Index into `DuelSession.sides`, in first-round pick order. */
export type SideIndex = number;

export interface DuelSide {
  name: string;
  draft: DraftSession;
}

/** One resolved turn, in the order it happened. */
export interface DuelTurn {
  slot: number;
  side: SideIndex;
  rollIndex: number;
}

export type DuelStatus = "in-progress" | "finished" | "abandoned";

export interface DuelSession {
  id: string;
  /** Missing on matches saved before formats existed (all IPL). */
  format?: Format;
  seed: number;
  createdAt: string;
  updatedAt: string;
  status: DuelStatus;
  sides: DuelSide[];
  /** Ratings stay off the screen until the result. Missing on matches saved before this option. */
  hideRatings?: boolean;
  /** Current position in the snake order. Always points at a side that can still draft. */
  slot: number;
  turns: DuelTurn[];
}

export class DuelRuleError extends Error {}

export const MAX_NAME_LENGTH = 24;

/** Snake order. For three sides: slot 0 → A, 1 → B, 2 → C, 3 → C, 4 → B, 5 → A, 6 → A, … */
export function sideForSlot(slot: number, sides: number): SideIndex {
  const round = Math.floor(slot / sides);
  const pos = slot % sides;
  return round % 2 === 0 ? pos : sides - 1 - pos;
}

const sideOpen = (duel: DuelSession, side: SideIndex) => duel.sides[side].draft.status === "in-progress";
const anySideOpen = (duel: DuelSession) => duel.sides.some((_, i) => sideOpen(duel, i));

export function cleanName(raw: string, fallback: string): string {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
  return name || fallback;
}

/** Tidied names in pick order. Blanks become "Player n" and repeats get a number. */
function uniqueNames(raw: string[]): string[] {
  const used = new Set<string>();
  return raw.map((r, i) => {
    const base = cleanName(r, `Player ${i + 1}`);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n})`;
    used.add(name.toLowerCase());
    return name;
  });
}

export interface DuelOptions {
  format?: Format;
  hideRatings?: boolean;
}

/** One name per team, in first-round pick order. */
export function createDuel(id: string, seed: number, names: string[], now: string, options: DuelOptions = {}): DuelSession {
  if (names.length < VERSUS.minTeams || names.length > VERSUS.maxTeams)
    throw new DuelRuleError(`A versus draft needs ${VERSUS.minTeams} to ${VERSUS.maxTeams} teams.`);
  const format = options.format ?? "ipl";
  return {
    id,
    format,
    seed,
    createdAt: now,
    updatedAt: now,
    status: "in-progress",
    sides: uniqueNames(names).map((name, i) => ({
      name,
      draft: createDraft(`${id}:${"abcdef"[i]}`, hashSeed(seed, "duel-side", i), now, { format }),
    })),
    hideRatings: options.hideRatings ?? false,
    slot: 0,
    turns: [],
  };
}

/** The side on the clock, or null when the duel is over. */
export function activeSide(duel: DuelSession): SideIndex | null {
  if (duel.status !== "in-progress") return null;
  return sideForSlot(duel.slot, duel.sides.length);
}

/** Players held by every side except `side`, keyed by player id (any season). */
export function blockedFor(duel: DuelSession, side: SideIndex): BlockedPlayers {
  return new Map(
    duel.sides
      .filter((_, i) => i !== side)
      .flatMap((holder) =>
        holder.draft.selections.map((s): [string, string] => {
          const pos = POSITIONS.find((p) => p.id === s.positionId)?.label ?? s.positionId;
          return [s.player.player.id, `Drafted by ${holder.name} (${pos}, ${recordLabel(s.player.season)}).`];
        }),
      ),
  );
}

function requireActive(duel: DuelSession): SideIndex {
  const side = activeSide(duel);
  if (side === null) throw new DuelRuleError("This match is over.");
  return side;
}

function withSide(duel: DuelSession, side: SideIndex, draft: DraftSession, now: string): DuelSession {
  const sides = duel.sides.map((s, i) => (i === side ? { ...s, draft } : s));
  return { ...duel, sides, updatedAt: now };
}

/** Move to the next snake slot whose side can still draft; finish when none can. */
function advance(duel: DuelSession, resolved: DuelTurn): DuelSession {
  const turns = [...duel.turns, resolved];
  if (!anySideOpen(duel)) return { ...duel, turns, status: "finished" };
  let slot = duel.slot + 1;
  while (!sideOpen(duel, sideForSlot(slot, duel.sides.length))) slot++;
  return { ...duel, turns, slot };
}

export function duelRoll(duel: DuelSession, franchises: Franchise[], teamSeasons: TeamSeason[], now: string): DuelSession {
  const side = requireActive(duel);
  return withSide(duel, side, applyRoll(duel.sides[side].draft, franchises, teamSeasons, now), now);
}

/** Swap the pending roll using one of this side's rerolls. The same side stays on the clock. */
export function duelReroll(duel: DuelSession, franchises: Franchise[], teamSeasons: TeamSeason[], now: string): DuelSession {
  const side = requireActive(duel);
  return withSide(duel, side, rerollRoll(duel.sides[side].draft, franchises, teamSeasons, now), now);
}

/** Pool entries for the side on the clock, with players held by other sides marked as taken. */
export function duelEvaluate(duel: DuelSession, pool: SeasonPlayer[]): PoolEntry[] {
  const side = requireActive(duel);
  return evaluatePool(duel.sides[side].draft, pool, POSITIONS, blockedFor(duel, side));
}

export function duelSelect(duel: DuelSession, sp: SeasonPlayer, positionId: string, now: string): DuelSession {
  const side = requireActive(duel);
  const before = duel.sides[side].draft;
  const roll = pendingRoll(before);
  const draft = selectPlayer(before, sp, positionId, now, POSITIONS, blockedFor(duel, side));
  return advance(withSide(duel, side, draft, now), { slot: duel.slot, side, rollIndex: roll!.index });
}

export function duelCanSkip(duel: DuelSession, entries: PoolEntry[]) {
  const side = activeSide(duel);
  if (side === null) return { ok: false, reason: "This match is over." };
  return canSkip(duel.sides[side].draft, entries);
}

export function duelSkip(duel: DuelSession, entries: PoolEntry[], now: string): DuelSession {
  const side = requireActive(duel);
  const before = duel.sides[side].draft;
  const roll = pendingRoll(before);
  const draft = skipRoll(before, entries, now);
  return advance(withSide(duel, side, draft, now), { slot: duel.slot, side, rollIndex: roll!.index });
}

export function abandonDuel(duel: DuelSession, now: string): DuelSession {
  return { ...duel, status: "abandoned", updatedAt: now };
}

/** The next `n` turns in snake order, skipping sides that have finished drafting. */
export function upcomingTurns(duel: DuelSession, n: number): SideIndex[] {
  if (duel.status !== "in-progress" || !anySideOpen(duel)) return [];
  const out: SideIndex[] = [];
  for (let slot = duel.slot; out.length < n; slot++) {
    const side = sideForSlot(slot, duel.sides.length);
    if (sideOpen(duel, side)) out.push(side);
  }
  return out;
}

export interface DuelSideScore {
  complete: boolean;
  strength: TeamStrength;
  /** Sum of individual player ratings: the first tie-break. */
  ratingSum: number;
}

export type DuelOutcome =
  | { kind: "win"; winner: SideIndex; by: "rating" | "tiebreak" | "forfeit" }
  /** Two or more sides level at the top on team rating and on the tie-break. */
  | { kind: "draw"; sides: SideIndex[] }
  | { kind: "no-result" };

export interface DuelStanding {
  side: SideIndex;
  /** 1 is the winner; level sides share a rank. Null when the XI was never completed. */
  rank: number | null;
}

export interface DuelResult {
  /** Indexed by side. */
  scores: DuelSideScore[];
  /** Every side, best first. */
  standings: DuelStanding[];
  outcome: DuelOutcome;
}

function scoreSide(side: DuelSide): DuelSideScore {
  const players = side.draft.selections.map((s) => s.player);
  return {
    complete: side.draft.status === "complete",
    strength: teamStrength(players),
    ratingSum: players.reduce((sum, p) => sum + rateSeasonPlayer(p).overall, 0),
  };
}

/**
 * Highest team rating wins. Equal ratings fall back to the sum of player ratings, then a
 * draw. A side that ran out of rolls before completing its XI forfeits and ranks below
 * every complete one; if nobody completed an XI, there is no result.
 */
export function duelResult(duel: DuelSession): DuelResult {
  const scores = duel.sides.map(scoreSide);
  const compare = (a: SideIndex, b: SideIndex) =>
    scores[b].strength.overall - scores[a].strength.overall || scores[b].ratingSum - scores[a].ratingSum;
  const all = scores.map((_, i) => i);
  const complete = all.filter((i) => scores[i].complete).sort(compare);
  const standings: DuelStanding[] = [
    ...complete.map((side) => ({ side, rank: 1 + complete.filter((other) => compare(other, side) < 0).length })),
    ...all.filter((i) => !scores[i].complete).map((side) => ({ side, rank: null })),
  ];

  const top = standings.filter((s) => s.rank === 1).map((s) => s.side);
  let outcome: DuelOutcome;
  if (complete.length === 0) outcome = { kind: "no-result" };
  else if (top.length > 1) outcome = { kind: "draw", sides: top };
  else if (complete.length === 1) outcome = { kind: "win", winner: top[0], by: "forfeit" };
  else {
    const level = scores[complete[0]].strength.overall === scores[complete[1]].strength.overall;
    outcome = { kind: "win", winner: top[0], by: level ? "tiebreak" : "rating" };
  }
  return { scores, standings, outcome };
}

export const pickNumber = (duel: DuelSession) => duel.turns.length + 1;

/** The unresolved roll of the side on the clock, if any. */
export function pendingRollFor(duel: DuelSession) {
  const side = activeSide(duel);
  return side === null ? null : pendingRoll(duel.sides[side].draft);
}
