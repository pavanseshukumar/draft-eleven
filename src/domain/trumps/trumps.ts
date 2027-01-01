/**
 * Trump Cards. Two to four players share one device. Each round everyone is dealt one career
 * card and the player on the call, who sees only their own, names a stat. The best number wins
 * the point. Players call in turn and may call a stat again only after all the others on their card,
 * so good calls have to be rationed.
 * Level scores go to a Super Over: one more call for each player who is level at the top.
 */
import type { StatCard } from "../cards/cards";
import type { Format } from "../config/formats";
import { TRUMPS } from "../config/game-config";
import { cleanNames } from "../names";
import { createRng } from "../rng";
import type { Wrestler } from "../ring/wrestlers";

export type TrumpStatId =
  | "matches"
  | "runs"
  | "highScore"
  | "batAverage"
  | "strikeRate"
  | "sixes"
  | "wickets"
  | "bowlAverage"
  | "economy"
  | "catches"
  // Ring Clash
  | "height"
  | "weight"
  | "debut"
  | "worldTitles"
  | "worldDays"
  | "icTitles"
  | "usTitles"
  | "tagTitles"
  | "rumbles"
  | "allTitles";

/** A cricketer's career, or a wrestler's in Ring Clash. */
export type PlayingCard = StatCard | Wrestler;

export interface TrumpStat {
  id: TrumpStatId;
  label: string;
  better: "high" | "low";
  digits: number;
  /** Null when the player has no such record, or too little of one to be a fair number. */
  value: (c: PlayingCard) => number | null;
  /** In a sentence, where the label in lower case won't do. */
  inText?: string;
  /** In place of "Highest wins" or "Lowest wins". */
  wins?: string;
  /** For a number that isn't written as one. */
  text?: (value: number) => string;
}

export const isWrestler = (c: PlayingCard): c is Wrestler => "height" in c;
/** Cricket numbers only exist on a cricketer, and wrestling ones on a wrestler. */
const cricket = (f: (c: StatCard) => number | null) => (c: PlayingCard) => (isWrestler(c) ? null : f(c));
const ring = (f: (c: Wrestler) => number | null) => (c: PlayingCard) => (isWrestler(c) ? f(c) : null);
const whenBatted = (f: (c: StatCard) => number | null) => cricket((c) => (c.innings >= TRUMPS.minInnings ? f(c) : null));
const whenBowled = (f: (c: StatCard) => number | null) => cricket((c) => (c.ballsBowled >= TRUMPS.minBallsBowled ? f(c) : null));

export const TRUMP_STATS: readonly TrumpStat[] = [
  { id: "matches", label: "Matches", better: "high", digits: 0, value: cricket((c) => c.matches) },
  { id: "runs", label: "Runs", better: "high", digits: 0, value: cricket((c) => c.runs) },
  { id: "highScore", label: "High score", better: "high", digits: 0, value: cricket((c) => c.highScore) },
  { id: "batAverage", label: "Bat average", better: "high", digits: 2, value: whenBatted((c) => c.batAverage) },
  { id: "strikeRate", label: "Strike rate", better: "high", digits: 1, value: whenBatted((c) => c.strikeRate) },
  { id: "sixes", label: "Sixes", better: "high", digits: 0, value: cricket((c) => c.sixes) },
  { id: "wickets", label: "Wickets", better: "high", digits: 0, value: cricket((c) => c.wickets) },
  { id: "bowlAverage", label: "Bowl average", better: "low", digits: 2, value: whenBowled((c) => c.bowlAverage) },
  { id: "economy", label: "Economy", better: "low", digits: 2, value: whenBowled((c) => c.economy) },
  { id: "catches", label: "Catches", better: "high", digits: 0, value: cricket((c) => c.catches) },
];

/** Six foot two, as in 6'2". */
const feet = (inches: number) => `${Math.floor(inches / 12)}'${inches % 12}"`;

export const RING_STATS: readonly TrumpStat[] = [
  { id: "worldTitles", label: "World titles", better: "high", digits: 0, value: ring((c) => c.world) },
  { id: "worldDays", label: "Days as champion", inText: "days as world champion", better: "high", digits: 0, value: ring((c) => c.worldDays) },
  { id: "icTitles", label: "IC titles", inText: "Intercontinental titles", better: "high", digits: 0, value: ring((c) => c.intercontinental) },
  { id: "usTitles", label: "US titles", inText: "United States titles", better: "high", digits: 0, value: ring((c) => c.unitedStates) },
  { id: "tagTitles", label: "Tag team titles", better: "high", digits: 0, value: ring((c) => c.tag) },
  { id: "allTitles", label: "Titles in all", better: "high", digits: 0, value: ring((c) => c.world + c.intercontinental + c.unitedStates + c.tag) },
  { id: "rumbles", label: "Rumble wins", inText: "Royal Rumble wins", better: "high", digits: 0, value: ring((c) => c.rumble) },
  { id: "debut", label: "Debut", better: "low", digits: 0, wins: "Earliest wins", text: String, value: ring((c) => c.debut) },
  { id: "height", label: "Height", better: "high", digits: 0, wins: "Tallest wins", text: feet, value: ring((c) => c.height) },
  { id: "weight", label: "Weight", better: "high", digits: 0, wins: "Heaviest wins", text: (v) => `${v} lb`, value: ring((c) => c.weight) },
];

const ALL_STATS = [...TRUMP_STATS, ...RING_STATS];
export const isStat = (x: unknown): x is TrumpStatId => ALL_STATS.some((s) => s.id === x);
export const trumpStat = (id: TrumpStatId): TrumpStat => ALL_STATS.find((s) => s.id === id)!;
export const winsBy = (stat: TrumpStat) => stat.wins ?? (stat.better === "high" ? "Highest wins" : "Lowest wins");
/** As part of a sentence: "named strike rate". */
export const statName = (stat: TrumpStat) => stat.inText ?? stat.label.toLowerCase();

export interface TrumpRound {
  /** 0 for the main game, then 1, 2, … for each Super Over. */
  stage: number;
  /** Players in this round, in name order. In a Super Over, only those level at the top. */
  players: number[];
  caller: number;
  /** One card per entry in `players`. */
  cards: StatCard[];
  /** Null until the caller names a stat. */
  stat: TrumpStatId | null;
  /** Null until called, and when the best number is shared. */
  winner: number | null;
}

export interface TrumpSession {
  id: string;
  format: Format;
  seed: number;
  createdAt: string;
  updatedAt: string;
  status: "in-progress" | "finished";
  names: string[];
  callsEach: number;
  /** The last one is the round on the table. */
  rounds: TrumpRound[];
  /** Cards still to be dealt. */
  deck: StatCard[];
}

export class TrumpRuleError extends Error {}

/** The part of a match that says who won what. Card Clash keeps its rounds in the same way. */
export type CardMatch = { names: string[]; rounds: CardRound[]; deckOf?: "wrestlers" };
/** What a tie-break is called. */
export const tieBreak = (s: CardMatch) => (s.deckOf ? "Sudden death" : "Super Over");
/** In Card Clash a card is null until its player puts it down. */
export type CardRound = Omit<TrumpRound, "cards"> & { cards: (PlayingCard | null)[] };

/** The most experienced players, so the cards are mostly familiar names. One card per person. */
export function trumpPool(cards: StatCard[]): StatCard[] {
  const seen = new Set<string>();
  return [...cards]
    .sort((a, b) => b.matches - a.matches || a.id.localeCompare(b.id))
    // Matches, runs, high score, wickets and catches are then never blank, so every card has something to call.
    .filter((c) => c.highScore !== null && !seen.has(c.id) && seen.add(c.id))
    .slice(0, TRUMPS.poolSize);
}

/** The pool in the order the seed deals it. */
export const shuffledPool = (cards: StatCard[], seed: number): StatCard[] => shuffled(trumpPool(cards), seed);

/** Any cards in the order the seed deals them. */
export function shuffled<T>(cards: readonly T[], seed: number): T[] {
  const deck = [...cards];
  const rng = createRng(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const isCalls = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= TRUMPS.minCalls && (n as number) <= TRUMPS.maxCalls;

export interface TrumpOptions {
  format: Format;
  callsEach: number;
}

export function createTrumps(
  id: string,
  seed: number,
  names: string[],
  cards: StatCard[],
  now: string,
  { format, callsEach }: TrumpOptions,
): TrumpSession {
  const n = names.length;
  if (n < TRUMPS.minPlayers || n > TRUMPS.maxPlayers)
    throw new TrumpRuleError(`Trump Cards needs ${TRUMPS.minPlayers} to ${TRUMPS.maxPlayers} players.`);
  if (!isCalls(callsEach)) throw new TrumpRuleError("Unknown match length.");
  const deck = shuffledPool(cards, seed);
  const mainGame = callsEach * n * n;
  if (deck.length < mainGame) throw new TrumpRuleError("There are not enough players in this format for that match.");
  const session: TrumpSession = {
    id,
    format,
    seed,
    createdAt: now,
    updatedAt: now,
    status: "in-progress",
    names: cleanNames(names),
    callsEach,
    rounds: [],
    // Kept in the save, so only as many as the longest possible match can use.
    deck: deck.slice(0, mainGame + TRUMPS.maxSuperOvers * n * n),
  };
  return deal(session, { stage: 0, players: session.names.map((_, i) => i), caller: 0 });
}

function deal(s: TrumpSession, next: { stage: number; players: number[]; caller: number }): TrumpSession {
  const n = next.players.length;
  return {
    ...s,
    rounds: [...s.rounds, { ...next, cards: s.deck.slice(0, n), stat: null, winner: null }],
    deck: s.deck.slice(n),
  };
}

export const currentRound = <R extends CardRound>(s: { rounds: R[] }): R => s.rounds.at(-1)!;

export const trumpScores = (s: CardMatch): number[] =>
  s.names.map((_, i) => s.rounds.filter((r) => r.winner === i).length);

/**
 * Why the caller cannot name this stat, or null when they can. A stat comes back once they have called
 * all the others on their card as often, so there is always one left. Each Super Over starts afresh.
 */
export function callBlocked(s: TrumpSession, stat: TrumpStatId): "used" | "no-record" | null {
  const round = currentRound(s);
  const own = round.cards[round.players.indexOf(round.caller)];
  const calls = s.rounds.filter((r) => r !== round && r.stage === round.stage && r.caller === round.caller);
  const times = (id: TrumpStatId) => calls.filter((r) => r.stat === id).length;
  const fewest = Math.min(...TRUMP_STATS.filter((x) => x.value(own) !== null).map((x) => times(x.id)));
  if (times(stat) > fewest) return "used";
  return trumpStat(stat).value(own) === null ? "no-record" : null;
}

/** Index into `cards` of the best number, or null when it is shared. A missing number never wins. */
export function bestCard(cards: PlayingCard[], id: TrumpStatId): number | null {
  const stat = trumpStat(id);
  const scores = cards.map((c) => {
    const v = stat.value(c);
    if (v === null) return -Infinity;
    return stat.better === "high" ? v : -v;
  });
  const best = Math.max(...scores);
  return best > -Infinity && scores.filter((x) => x === best).length === 1 ? scores.indexOf(best) : null;
}

export function callStat(s: TrumpSession, stat: TrumpStatId, now: string): TrumpSession {
  const round = currentRound(s);
  if (s.status !== "in-progress") throw new TrumpRuleError("This match is over.");
  if (round.stat) throw new TrumpRuleError("This round has already been called.");
  const blocked = callBlocked(s, stat);
  if (blocked === "used") throw new TrumpRuleError(`${s.names[round.caller]} has already called ${trumpStat(stat).label}.`);
  if (blocked) throw new TrumpRuleError("That card has no record for this stat.");
  const best = bestCard(round.cards, stat);
  const called = { ...round, stat, winner: best === null ? null : round.players[best] };
  return { ...s, rounds: [...s.rounds.slice(0, -1), called], updatedAt: now };
}

export type NextStep = { kind: "round"; stage: number; players: number[]; caller: number } | { kind: "finish" };

/** Rounds in a stage: every player in it calls the same number of times. */
const stageLength = (s: TrumpSession, stage: number, players: number) => players * (stage === 0 ? s.callsEach : 1);

/** What follows the round on the table once it has been called. */
export const nextStep = (s: TrumpSession): NextStep =>
  stepAfter(s, stageLength(s, currentRound(s).stage, currentRound(s).players.length), (leaders) => currentRound(s).stage < TRUMPS.maxSuperOvers && s.deck.length >= leaders ** 2);

/** The same for any game of rounds. `length` is how many the stage has, and `canGoOn` whether leaders who are level can play another. */
export function stepAfter(s: CardMatch, length: number, canGoOn: (leaders: number) => boolean): NextStep {
  const { stage, players } = currentRound(s);
  const scores = trumpScores(s);
  const played = s.rounds.filter((r) => r.stage === stage).length;
  const left = length - played;
  const [first, second] = players.map((p) => scores[p]).sort((a, b) => b - a);
  // A lead that cannot be caught ends the match early.
  if (first - second > left) return { kind: "finish" };
  if (left > 0) return { kind: "round", stage, players, caller: players[played % players.length] };
  const leaders = players.filter((p) => scores[p] === first);
  if (leaders.length === 1 || !canGoOn(leaders.length)) return { kind: "finish" };
  return { kind: "round", stage: stage + 1, players: leaders, caller: leaders[0] };
}

/** Clears the table: deals the next round, or ends the match. */
export function advance(s: TrumpSession, now: string): TrumpSession {
  if (s.status !== "in-progress") throw new TrumpRuleError("This match is over.");
  if (!currentRound(s).stat) throw new TrumpRuleError("Call a stat first.");
  const next = nextStep(s);
  const updated = { ...s, updatedAt: now };
  // The rest of the deck is never needed again.
  return next.kind === "finish" ? { ...updated, status: "finished", deck: [] } : deal(updated, next);
}

/** Everyone level at the top. One entry is an outright win. */
export function trumpWinners(s: CardMatch): number[] {
  const scores = trumpScores(s);
  const best = Math.max(...scores);
  return scores.flatMap((x, i) => (x === best ? [i] : []));
}
