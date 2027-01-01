/**
 * Who Am I? Clues about a mystery cricketer appear one by one, from vague to obvious. The first to
 * buzz stops the clues and has a few seconds to name them. Right, and the points are theirs: more
 * for fewer clues. Wrong, and they are out until the next round. Most points wins.
 *
 * Jersey Number is the same game, where the first clue is a country and the number on a shirt.
 *
 * Only the server knows the answer until a round is over. Until then it is `sealed`.
 */
import type { Format } from "../config/formats";
import { WHOAMI } from "../config/game-config";
import { cleanNames } from "../names";

export interface Mystery {
  playerId: string;
  name: string;
  /** Who they played for, and when. */
  line: string;
}

/** What Jersey Number shows from the start. */
export interface Shirt {
  team: string;
  number: number;
}

export interface WhoRound {
  /** Jersey Number only. */
  shirt?: Shirt;
  /** The answer, encrypted by the server. */
  sealed: string;
  clues: string[];
  /** The side that has buzzed and is answering. */
  buzz: number | null;
  /** `name` is null when they ran out of time. */
  wrong: { side: number; name: string | null }[];
  /** Null until the round is over. */
  answer: Mystery | null;
  winner: number | null;
  points: number;
}

export interface WhoSession {
  id: string;
  format: Format;
  createdAt: string;
  updatedAt: string;
  status: "in-progress" | "finished";
  names: string[];
  /** How many rounds the match has. */
  length: number;
  /** Seconds between clues. */
  clueSeconds: number;
  rounds: WhoRound[];
  /** When the next clue is due, the answer has to be in, or the next round starts. */
  endsAt: string;
  /** Milliseconds left before the next clue when somebody buzzed. */
  paused: number;
}

export class WhoRuleError extends Error {}

const plus = (at: string, ms: number) => new Date(Date.parse(at) + ms).toISOString();

export function createWho(id: string, names: string[], now: string, { format, rounds, clueSeconds }: { format: Format; rounds: number; clueSeconds: number }): WhoSession {
  if (names.length < WHOAMI.minPlayers || names.length > WHOAMI.maxPlayers)
    throw new WhoRuleError(`This game needs ${WHOAMI.minPlayers} to ${WHOAMI.maxPlayers} players.`);
  return { id, format, createdAt: now, updatedAt: now, status: "in-progress", names: cleanNames(names), length: rounds, clueSeconds, rounds: [], endsAt: now, paused: 0 };
}

export type WhoPhase = "clues" | "answering" | "reveal";
export const whoRound = (s: WhoSession): WhoRound | null => s.rounds.at(-1) ?? null;
export const whoPhase = (s: WhoSession): WhoPhase => {
  const round = whoRound(s);
  return !round || round.answer ? "reveal" : round.buzz !== null ? "answering" : "clues";
};

/** What a right answer is worth now. */
export const worth = (round: WhoRound) => WHOAMI.clues + 1 - round.clues.length;

export const whoScores = (s: WhoSession) => s.names.map((_, i) => s.rounds.reduce((sum, r) => sum + (r.winner === i ? r.points : 0), 0));

const withRound = (s: WhoSession, change: Partial<WhoRound>, now: string, endsAt: string, paused = 0): WhoSession => ({
  ...s,
  rounds: [...s.rounds.slice(0, -1), { ...s.rounds.at(-1)!, ...change }],
  updatedAt: now,
  endsAt,
  paused,
});

function requirePhase(s: WhoSession, phase: WhoPhase, message: string) {
  if (s.status !== "in-progress") throw new WhoRuleError("This match is over.");
  if (whoPhase(s) !== phase) throw new WhoRuleError(message);
}

export function openRound(s: WhoSession, sealed: string, clue: string, now: string, shirt?: Shirt): WhoSession {
  requirePhase(s, "reveal", "This round isn't over.");
  if (s.rounds.length >= s.length) throw new WhoRuleError("That was the last round.");
  const round: WhoRound = { ...(shirt && { shirt }), sealed, clues: [clue], buzz: null, wrong: [], answer: null, winner: null, points: 0 };
  return { ...s, rounds: [...s.rounds, round], updatedAt: now, endsAt: plus(now, s.clueSeconds * 1000), paused: 0 };
}

export function addClue(s: WhoSession, clue: string, now: string): WhoSession {
  requirePhase(s, "clues", "This isn't the time for a clue.");
  const { clues } = whoRound(s)!;
  if (clues.length >= WHOAMI.clues) throw new WhoRuleError("There are no more clues.");
  return withRound(s, { clues: [...clues, clue] }, now, plus(now, s.clueSeconds * 1000));
}

export const lockedOut = (round: WhoRound, side: number) => round.wrong.some((w) => w.side === side);

export function buzz(s: WhoSession, side: number, now: string): WhoSession {
  const round = whoRound(s);
  if (round && round.buzz !== null) throw new WhoRuleError(round.buzz === side ? "You've already buzzed." : `${s.names[round.buzz]} buzzed first.`);
  requirePhase(s, "clues", "This round is over.");
  if (lockedOut(round!, side)) throw new WhoRuleError("You're out until the next round.");
  return withRound(s, { buzz: side }, now, plus(now, WHOAMI.answerSeconds * 1000), Math.max(0, Date.parse(s.endsAt) - Date.parse(now)));
}

/** `answer` is given when the guess is right. `name` is null when time ran out. */
export function guess(s: WhoSession, name: string | null, answer: Mystery | null, now: string): WhoSession {
  requirePhase(s, "answering", "Buzz first.");
  const round = whoRound(s)!;
  const side = round.buzz!;
  if (answer) return withRound(s, { answer, winner: side, points: worth(round) }, now, plus(now, WHOAMI.revealSeconds * 1000));
  return withRound(s, { buzz: null, wrong: [...round.wrong, { side, name }] }, now, plus(now, Math.max(s.paused, WHOAMI.resumeSeconds * 1000)));
}

/** Nobody got it. */
export function reveal(s: WhoSession, answer: Mystery, now: string): WhoSession {
  requirePhase(s, "clues", "This round isn't over.");
  return withRound(s, { answer }, now, plus(now, WHOAMI.revealSeconds * 1000));
}

export function finishWho(s: WhoSession, now: string): WhoSession {
  requirePhase(s, "reveal", "This round isn't over.");
  return { ...s, status: "finished", updatedAt: now };
}
