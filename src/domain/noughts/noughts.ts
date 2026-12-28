/**
 * Cricket Noughts & Crosses. Two players share one device and a 3×3 grid. Each row is a team
 * and each column a team or a career feat. On your turn, pick a square and name a cricketer who
 * fits both headings: right and the square is yours, wrong and the turn passes. Three in a row
 * wins. Each side has one steal, a try at a square the other side holds.
 */
import type { CardPlayer, CardSet, StatCard } from "../cards/cards";
import type { Format } from "../config/formats";
import { NOUGHTS } from "../config/game-config";
import { cleanNames } from "../names";
import { createRng, type Rng } from "../rng";
import { check, FEATS, featCriterion, meets, teamCriterion, type Criterion } from "./criteria";

export type NoughtsSide = 0 | 1;

export interface Claim {
  side: NoughtsSide;
  playerId: string;
  name: string;
}

export interface NoughtsTurn {
  side: NoughtsSide;
  result: "claimed" | "stolen" | "missed" | "passed";
  /** Null when the turn was passed. */
  cell: number | null;
  playerId: string | null;
  name: string | null;
  /** Headings the player did not fit, on a miss. */
  failed: string[];
  /** The turn was an attempt on a square the other side held. */
  steal: boolean;
}

export interface NoughtsSession {
  id: string;
  format: Format;
  seed: number;
  createdAt: string;
  updatedAt: string;
  status: "in-progress" | "finished" | "abandoned";
  names: string[];
  rows: Criterion[];
  cols: Criterion[];
  /** Nine squares, row by row. */
  cells: (Claim | null)[];
  turns: NoughtsTurn[];
}

export class NoughtsRuleError extends Error {}

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export const cellCriteria = (g: Pick<NoughtsSession, "rows" | "cols">, cell: number): [Criterion, Criterion] => [
  g.rows[Math.floor(cell / 3)],
  g.cols[cell % 3],
];

const fits = (cards: StatCard[], criteria: Criterion[], format: Format) =>
  cards.some((c) => criteria.every((k) => meets(c, k, format)));

/** Everyone who fits a square, most experienced first. */
export const answersFor = (s: NoughtsSession, cell: number, players: CardPlayer[]): CardPlayer[] => {
  const experience = (p: CardPlayer) => Math.max(...p.cards.map((c) => c.matches));
  return players
    .filter((p) => fits(p.cards, cellCriteria(s, cell), s.format))
    .sort((a, b) => experience(b) - experience(a));
};

function sample<T>(rng: Rng, items: readonly T[], n: number): T[] {
  const left = [...items];
  return Array.from({ length: Math.min(n, left.length) }, () => left.splice(rng.int(left.length), 1)[0]);
}

function randomGrid(rng: Rng, format: Format, teams: Criterion[]) {
  const rows = sample(rng, teams, 3);
  // Players move between IPL franchises, so two franchises make a good square. Countries do not.
  const teamCols = format === "ipl" ? sample(rng, teams.filter((t) => !rows.includes(t)), rng.int(2)) : [];
  const groups = new Set<string>();
  const feats = sample(rng, FEATS[format], FEATS[format].length).filter((f) => !groups.has(f.group) && groups.add(f.group));
  const cols = sample(rng, [...teamCols, ...feats.slice(0, 3 - teamCols.length).map(featCriterion)], 3);
  return { rows, cols };
}

/** A grid on which every square has several answers. Asks for fewer if the data cannot supply that. */
export function makeGrid(seed: number, set: CardSet, format: Format): Pick<NoughtsSession, "rows" | "cols"> {
  const rng = createRng(seed);
  const teams = set.teams.map(teamCriterion);
  for (const min of NOUGHTS.minAnswers) {
    for (let attempt = 0; attempt < 300; attempt++) {
      const grid = randomGrid(rng, format, teams);
      const ok = Array.from({ length: 9 }, (_, cell) => cell).every((cell) => {
        const criteria = cellCriteria(grid, cell);
        const ids = new Set(set.cards.filter((c) => criteria.every((k) => meets(c, k, format))).map((c) => c.id));
        return ids.size >= min;
      });
      if (ok) return grid;
    }
  }
  throw new NoughtsRuleError("There is not enough data in this format to make a grid.");
}

export function createNoughts(id: string, seed: number, names: string[], set: CardSet, now: string, format: Format): NoughtsSession {
  if (names.length !== 2) throw new NoughtsRuleError("Noughts & Crosses needs two players.");
  return {
    id,
    format,
    seed,
    createdAt: now,
    updatedAt: now,
    status: "in-progress",
    names: cleanNames(names),
    ...makeGrid(seed, set, format),
    cells: Array(9).fill(null),
    turns: [],
  };
}

export const sideToPlay = (s: NoughtsSession): NoughtsSide => (s.turns.length % 2) as NoughtsSide;

/** An attempt uses the steal up, whether or not it comes off. */
export const stealsLeft = (s: NoughtsSession, side: NoughtsSide) =>
  NOUGHTS.steals - s.turns.filter((t) => t.side === side && t.steal).length;

/** Players named correctly, by either side. A wrong answer can still be right elsewhere. */
export const usedPlayers = (s: NoughtsSession): Set<string> =>
  new Set(s.turns.filter((t) => t.result === "claimed" || t.result === "stolen").map((t) => t.playerId!));

/** Whether the side to play may try this square. */
export function canPlay(s: NoughtsSession, cell: number): boolean {
  if (s.status !== "in-progress") return false;
  const side = sideToPlay(s);
  const held = s.cells[cell];
  return !held || (held.side !== side && stealsLeft(s, side) > 0);
}

/** Unanswered turns in a row, counting back from the latest. */
function blankTurns(turns: NoughtsTurn[]): number {
  const last = turns.findLastIndex((t) => t.result === "claimed" || t.result === "stolen");
  return turns.length - 1 - last;
}

export const winningLine = (s: NoughtsSession): number[] | null =>
  LINES.find(([a, b, c]) => s.cells[a] && s.cells[a]!.side === s.cells[b]?.side && s.cells[a]!.side === s.cells[c]?.side) ?? null;

export const squaresHeld = (s: NoughtsSession, side: NoughtsSide) => s.cells.filter((c) => c?.side === side).length;

function endTurn(s: NoughtsSession, turn: NoughtsTurn, now: string): NoughtsSession {
  const next = { ...s, turns: [...s.turns, turn], updatedAt: now };
  const over = winningLine(next) !== null || next.cells.every(Boolean) || blankTurns(next.turns) >= NOUGHTS.maxBlankTurns;
  return over ? { ...next, status: "finished" } : next;
}

export function answer(s: NoughtsSession, cell: number, player: CardPlayer, now: string): NoughtsSession {
  if (s.status !== "in-progress") throw new NoughtsRuleError("This match is over.");
  if (!canPlay(s, cell)) throw new NoughtsRuleError("You can't play that square.");
  if (usedPlayers(s).has(player.id)) throw new NoughtsRuleError(`${player.name} has already been used in this match.`);
  const side = sideToPlay(s);
  const steal = s.cells[cell] !== null;
  const criteria = cellCriteria(s, cell);
  const right = fits(player.cards, criteria, s.format);
  // Nobody loses a turn over a gap in the data.
  const unclear = player.cards.some((c) => criteria.every((k) => check(c, k, s.format) !== false));
  if (!right && unclear) throw new NoughtsRuleError(`Our record of ${player.name} is too incomplete to check. Name someone else.`);
  const turn: NoughtsTurn = {
    side,
    result: right ? (steal ? "stolen" : "claimed") : "missed",
    cell,
    playerId: player.id,
    name: player.name,
    failed: right ? [] : criteria.filter((k) => !fits(player.cards, [k], s.format)).map((k) => k.label),
    steal,
  };
  const cells = right ? s.cells.map((c, i) => (i === cell ? { side, playerId: player.id, name: player.name } : c)) : s.cells;
  return endTurn({ ...s, cells }, turn, now);
}

export function pass(s: NoughtsSession, now: string): NoughtsSession {
  if (s.status !== "in-progress") throw new NoughtsRuleError("This match is over.");
  return endTurn(s, { side: sideToPlay(s), result: "passed", cell: null, playerId: null, name: null, failed: [], steal: false }, now);
}

export const abandonNoughts = (s: NoughtsSession, now: string): NoughtsSession => ({ ...s, status: "abandoned", updatedAt: now });

export type NoughtsOutcome = { kind: "win"; winner: NoughtsSide; by: "line" | "squares" } | { kind: "draw" };

/** Three in a row wins. Otherwise the side holding more squares does. */
export function noughtsOutcome(s: NoughtsSession): NoughtsOutcome {
  const line = winningLine(s);
  if (line) return { kind: "win", winner: s.cells[line[0]]!.side, by: "line" };
  const [a, b] = [squaresHeld(s, 0), squaresHeld(s, 1)];
  return a === b ? { kind: "draw" } : { kind: "win", winner: a > b ? 0 : 1, by: "squares" };
}
