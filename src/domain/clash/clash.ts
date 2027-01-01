/**
 * Card Clash. Everyone is dealt a hand of career cards and plays one of them each round, all at the same
 * time and in any order. Whoever leads also names a stat in secret. Once every card is down, the cards and
 * the stat are shown, and the best number wins the round. The lead moves on one player each
 * round, and a stat can be named as often as anyone likes: what runs out is the good cards.
 * Level scores go to a Super Over, with new cards for the players who are level and one lead each.
 *
 * Ring Clash is the same game with wrestlers for cards. Its tie-break is called sudden death.
 */
import type { StatCard } from "../cards/cards";
import type { Format } from "../config/formats";
import { CLASH } from "../config/game-config";
import { cleanNames } from "../names";
import { WRESTLERS } from "../ring/wrestlers";
import { bestCard, currentRound, RING_STATS, shuffled, shuffledPool, stepAfter, TRUMP_STATS, trumpStat, type CardRound, type NextStep, type PlayingCard, type TrumpStatId } from "../trumps/trumps";

export interface ClashSession {
  id: string;
  /** Missing with cricketers. */
  deckOf?: "wrestlers";
  /** Means nothing with wrestlers. */
  format: Format;
  seed: number;
  createdAt: string;
  updatedAt: string;
  status: "in-progress" | "finished";
  names: string[];
  handSize: number;
  /** What each side still holds. */
  hands: PlayingCard[][];
  /** The last one is on the table. `players` start with whoever leads. A card is null, or missing, until its player puts it down. */
  rounds: CardRound[];
  /** Cards nobody was dealt, for a Super Over. */
  deck: PlayingCard[];
}

export class ClashRuleError extends Error {}

export const isHandSize = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= CLASH.minHand && (n as number) <= CLASH.maxHand;
/** There are fewer wrestlers than cricketers to deal. */
export const maxHandIn = (game: "clash" | "ring") => (game === "ring" ? CLASH.maxRingHand : CLASH.maxHand);

/** One more than they will play, so that even the last round is a choice. */
const superOverHand = (players: number) => players + 1;

export function createClash(
  id: string,
  seed: number,
  names: string[],
  /** Career cards, or null to play with wrestlers. */
  cards: StatCard[] | null,
  now: string,
  { format, handSize }: { format: Format; handSize: number },
): ClashSession {
  const n = names.length;
  if (n < CLASH.minPlayers || n > CLASH.maxPlayers) throw new ClashRuleError(`This game needs ${CLASH.minPlayers} to ${CLASH.maxPlayers} players.`);
  const max = maxHandIn(cards ? "clash" : "ring");
  if (!isHandSize(handSize) || handSize > max) throw new ClashRuleError(`A hand has ${CLASH.minHand} to ${max} cards.`);
  const deck: PlayingCard[] = cards ? shuffledPool(cards, seed) : shuffled(WRESTLERS, seed);
  const dealt = n * handSize;
  if (deck.length < dealt) throw new ClashRuleError("There are not enough players in this format for that many cards.");
  const players = names.map((_, i) => i);
  return {
    id,
    ...(cards ? {} : { deckOf: "wrestlers" as const }),
    format,
    seed,
    createdAt: now,
    updatedAt: now,
    status: "in-progress",
    names: cleanNames(names),
    handSize,
    hands: players.map((i) => deck.slice(i * handSize, (i + 1) * handSize)),
    rounds: [{ stage: 0, players, caller: 0, cards: [], stat: null, winner: null }],
    // Kept in the save, so only as many as the longest possible match can use.
    deck: deck.slice(dealt, dealt + CLASH.maxSuperOvers * n * superOverHand(n)),
  };
}

/** Everyone who has yet to put a card down this round, whoever leads first. */
export const sidesToPlay = (s: ClashSession): number[] => {
  const { cards, players } = currentRound(s);
  return players.filter((_, i) => !cards[i]);
};

/** The numbers on the cards of this match. */
export const statsOf = (s: ClashSession) => (s.deckOf === "wrestlers" ? RING_STATS : TRUMP_STATS);

/** True once everyone has played a card and they lie face up. */
export const roundShown = (s: ClashSession): boolean => sidesToPlay(s).length === 0;

/** The card a side has put down this round. */
export const cardDown = (s: ClashSession, side: number): PlayingCard | null => {
  const { cards, players } = currentRound(s);
  return cards[players.indexOf(side)] ?? null;
};

/** Plays a card from a side's hand. `stat` is for the one who leads, and null for everyone else. */
export function playCard(s: ClashSession, side: number, cardId: string, stat: TrumpStatId | null, now: string): ClashSession {
  const round = currentRound(s);
  if (s.status !== "in-progress") throw new ClashRuleError("This match is over.");
  if (roundShown(s)) throw new ClashRuleError("Everyone has played a card this round.");
  if (!round.players.includes(side)) throw new ClashRuleError("You're not in this round.");
  if (cardDown(s, side)) throw new ClashRuleError("You've already played a card this round.");
  const card = s.hands[side].find((c) => c.id === cardId);
  if (!card) throw new ClashRuleError("That card isn't in your hand.");
  const leads = side === round.caller;
  if (!leads && stat) throw new ClashRuleError("Only whoever leads names the number.");
  if (leads && !stat) throw new ClashRuleError("Choose a number first.");
  if (stat && trumpStat(stat).value(card) === null) throw new ClashRuleError("That card has no record for this number.");
  const called = round.stat ?? stat;
  const cards = round.players.map((p, i) => (p === side ? card : (round.cards[i] ?? null)));
  const down = cards.filter((c) => c !== null);
  // The leader is one of them, so by then the number has been named.
  const best = down.length === cards.length ? bestCard(down, called!) : null;
  return {
    ...s,
    updatedAt: now,
    hands: s.hands.map((hand, i) => (i === side ? hand.filter((c) => c !== card) : hand)),
    rounds: [...s.rounds.slice(0, -1), { ...round, stat: called, cards, winner: best === null ? null : round.players[best] }],
  };
}

/** What follows the round on the table once its cards are up. Players come in playing order. */
export function nextClash(s: ClashSession): NextStep {
  const { stage, players } = currentRound(s);
  const length = stage === 0 ? s.handSize : players.length;
  const next = stepAfter(s, length, (leaders) => stage < CLASH.maxSuperOvers && s.deck.length >= leaders * superOverHand(leaders));
  if (next.kind === "finish" || next.stage > stage) return next;
  const [first, ...rest] = players;
  return { ...next, players: [...rest, first], caller: rest[0] };
}

/** Clears the table for the next round, or ends the match. */
export function advanceClash(s: ClashSession, now: string): ClashSession {
  if (s.status !== "in-progress") throw new ClashRuleError("This match is over.");
  if (!roundShown(s)) throw new ClashRuleError("Not everyone has played a card yet.");
  const next = nextClash(s);
  // Cards that are left are never needed again.
  if (next.kind === "finish") return { ...s, updatedAt: now, status: "finished", hands: s.hands.map(() => []), deck: [] };
  const { stage, players, caller } = next;
  const rounds = [...s.rounds, { stage, players, caller, cards: [], stat: null, winner: null }];
  if (stage === currentRound(s).stage) return { ...s, updatedAt: now, rounds };
  const size = superOverHand(players.length);
  return {
    ...s,
    updatedAt: now,
    rounds,
    hands: s.hands.map((_, side) => {
      const i = players.indexOf(side);
      return i < 0 ? [] : s.deck.slice(i * size, (i + 1) * size);
    }),
    deck: s.deck.slice(players.length * size),
  };
}

/**
 * A sound play for someone who ran out of time, going by how many of the undealt cards each number beats.
 * Whoever leads gets their best number. The others get their best card all round, since they can't know the number.
 */
export function bestPlay(s: ClashSession, side: number): { cardId: string; stat: TrumpStatId | null } {
  const leading = currentRound(s).caller === side;
  const plays = s.hands[side].flatMap((card) => {
    const stats = statsOf(s).filter((stat) => stat.value(card) !== null).map(({ id, value, better }) => {
      const own = value(card)!;
      const beaten = s.deck.filter((c) => {
        const other = value(c);
        return other === null || (better === "high" ? own > other : own < other);
      }).length;
      return { cardId: card.id, stat: id as TrumpStatId | null, beaten };
    });
    return leading ? stats : [{ cardId: card.id, stat: null, beaten: stats.reduce((sum, x) => sum + x.beaten, 0) }];
  });
  const { cardId, stat } = plays.reduce((a, b) => (b.beaten > a.beaten ? b : a));
  return { cardId, stat };
}
