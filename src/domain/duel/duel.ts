/**
 * 1v1 snake draft. Two players share one device and take turns; each turn is one
 * ROLL (franchise + season) resolved by the player on the clock. Turn order snakes:
 * A, B, B, A, A, B, … Each side fills its own eleven positions under the normal
 * draft rules, including its own rerolls, and a player drafted by either side (any
 * season) is off the board for both. When both sides are done, the higher team rating wins.
 */
import { POSITIONS } from "../config/game-config";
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
import type { Franchise, SeasonPlayer, TeamSeason } from "../types";

export type SideIndex = 0 | 1;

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
  seed: number;
  createdAt: string;
  updatedAt: string;
  status: DuelStatus;
  sides: [DuelSide, DuelSide];
  /** Current position in the snake order. Always points at a side that can still draft. */
  slot: number;
  turns: DuelTurn[];
}

export class DuelRuleError extends Error {}

export const MAX_NAME_LENGTH = 24;

/** Snake order: slot 0 → A, 1 → B, 2 → B, 3 → A, 4 → A, … */
export function sideForSlot(slot: number): SideIndex {
  const round = Math.floor(slot / 2);
  const pos = (slot % 2) as SideIndex;
  return round % 2 === 0 ? pos : ((1 - pos) as SideIndex);
}

const sideOpen = (duel: DuelSession, side: SideIndex) => duel.sides[side].draft.status === "in-progress";

export function cleanName(raw: string, fallback: string): string {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
  return name || fallback;
}

export function createDuel(id: string, seed: number, names: [string, string], now: string): DuelSession {
  const a = cleanName(names[0], "Player 1");
  let b = cleanName(names[1], "Player 2");
  if (b.toLowerCase() === a.toLowerCase()) b = `${b} (2)`;
  return {
    id,
    seed,
    createdAt: now,
    updatedAt: now,
    status: "in-progress",
    sides: [
      { name: a, draft: createDraft(`${id}:a`, hashSeed(seed, "duel-side", 0), now) },
      { name: b, draft: createDraft(`${id}:b`, hashSeed(seed, "duel-side", 1), now) },
    ],
    slot: 0,
    turns: [],
  };
}

/** The side on the clock, or null when the duel is over. */
export function activeSide(duel: DuelSession): SideIndex | null {
  if (duel.status !== "in-progress") return null;
  return sideForSlot(duel.slot);
}

export const otherSide = (side: SideIndex): SideIndex => (side === 0 ? 1 : 0);

/** Players held by the opponent of `side`, keyed by player id (any season). */
export function blockedFor(duel: DuelSession, side: SideIndex): BlockedPlayers {
  const opp = duel.sides[otherSide(side)];
  return new Map(
    opp.draft.selections.map((s) => {
      const pos = POSITIONS.find((p) => p.id === s.positionId)?.label ?? s.positionId;
      return [s.player.player.id, `Drafted by ${opp.name} (${pos}, ${s.player.season.teamName} ${s.player.season.season}).`];
    }),
  );
}

function requireActive(duel: DuelSession): SideIndex {
  const side = activeSide(duel);
  if (side === null) throw new DuelRuleError("This match is over.");
  return side;
}

function withSide(duel: DuelSession, side: SideIndex, draft: DraftSession, now: string): DuelSession {
  const sides = [...duel.sides] as [DuelSide, DuelSide];
  sides[side] = { ...sides[side], draft };
  return { ...duel, sides, updatedAt: now };
}

/** Move to the next snake slot whose side can still draft; finish when neither can. */
function advance(duel: DuelSession, resolved: DuelTurn): DuelSession {
  const turns = [...duel.turns, resolved];
  if (!sideOpen(duel, 0) && !sideOpen(duel, 1)) return { ...duel, turns, status: "finished" };
  let slot = duel.slot + 1;
  while (!sideOpen(duel, sideForSlot(slot))) slot++;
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

/** Pool entries for the side on the clock, with the opponent's players marked as taken. */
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
  if (duel.status !== "in-progress") return [];
  const out: SideIndex[] = [];
  for (let slot = duel.slot; out.length < n && slot < duel.slot + 200; slot++) {
    const side = sideForSlot(slot);
    if (sideOpen(duel, side)) out.push(side);
    // Once one side is done, only the other remains; stop if neither can draft.
    if (!sideOpen(duel, 0) && !sideOpen(duel, 1)) break;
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
  | { kind: "win"; winner: SideIndex; by: "rating" | "tiebreak" | "forfeit"; margin: number }
  | { kind: "draw" }
  | { kind: "no-result" };

export interface DuelResult {
  scores: [DuelSideScore, DuelSideScore];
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
 * Higher team rating wins. Equal ratings fall back to the sum of player ratings,
 * then a draw. A side that ran out of rolls before completing its XI forfeits;
 * if both did, there is no result.
 */
export function duelResult(duel: DuelSession): DuelResult {
  const scores: [DuelSideScore, DuelSideScore] = [scoreSide(duel.sides[0]), scoreSide(duel.sides[1])];
  const [a, b] = scores;
  let outcome: DuelOutcome;
  if (!a.complete && !b.complete) outcome = { kind: "no-result" };
  else if (a.complete !== b.complete) outcome = { kind: "win", winner: a.complete ? 0 : 1, by: "forfeit", margin: 0 };
  else if (a.strength.overall !== b.strength.overall) {
    const winner: SideIndex = a.strength.overall > b.strength.overall ? 0 : 1;
    outcome = { kind: "win", winner, by: "rating", margin: Math.abs(a.strength.overall - b.strength.overall) };
  } else if (a.ratingSum !== b.ratingSum) {
    const winner: SideIndex = a.ratingSum > b.ratingSum ? 0 : 1;
    outcome = { kind: "win", winner, by: "tiebreak", margin: Math.abs(a.ratingSum - b.ratingSum) };
  } else outcome = { kind: "draw" };
  return { scores, outcome };
}

export const pickNumber = (duel: DuelSession) => duel.turns.length + 1;

/** The unresolved roll of the side on the clock, if any. */
export function pendingRollFor(duel: DuelSession) {
  const side = activeSide(duel);
  return side === null ? null : pendingRoll(duel.sides[side].draft);
}
