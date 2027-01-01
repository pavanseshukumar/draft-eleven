/**
 * Party rooms: a versus game with everyone on their own phone, joined by a code.
 *
 * A room is a numbered list of entries that is only ever added to. The server checks each request
 * against the rules, then writes the next entry; every phone replays the same list to get the
 * same room. Two people acting at once compete for the same number, so only one of them succeeds.
 */
import { closeAuction, confirmXi, createAuction, dropOut, finishAuction, hammer, isBid, movePlayer, openLot, placeBid, type AuctionSession } from "../auction/auction";
import { advanceClash, createClash, isHandSize, maxHandIn, playCard, roundShown, sidesToPlay, type ClashSession } from "../clash/clash";
import { groupPlayers, type CardPlayer, type CardSet } from "../cards/cards";
import { COLORS, freeColor, isColor } from "../colors";
import { isFormat, type Format } from "../config/formats";
import { AUCTION, CLASH, PARTY, WHOAMI } from "../config/game-config";
import { pendingRoll, type RolledTeam } from "../draft/draft";
import { activeSide, createDuel, duelRecordRoll, duelSelect, duelSkip, type DuelSession } from "../duel/duel";
import { cardsShown, formatFor, GAMES, hasToss, isClash, isGame, isQuiz, sideOnClock, type GameId, type Match } from "../match/match";
import { cleanName } from "../names";
import { answer, createNoughts, pass, type NoughtsSession } from "../noughts/noughts";
import { advance, callStat, createTrumps, currentRound, isCalls, isStat, TRUMP_STATS, type TrumpSession, type TrumpStatId } from "../trumps/trumps";
import type { SeasonPlayer } from "../types";
import { addClue, buzz, createWho, finishWho, guess, openRound, reveal, whoPhase, whoRound, type Mystery, type Shirt, type WhoSession } from "../whoami/whoami";

export interface PartySettings {
  game: GameId;
  format: Format;
  /** For a turn, a clue or the first bid: see `GAMES[game].time`. */
  turnSeconds: number;
  /** Draft XI only. An auction always hides them until the result. */
  hideRatings: boolean;
  /** Trump Cards only. */
  callsEach: number;
  /** Who Am I? only. */
  rounds: number;
  /** Card Clash only: the cards each player is dealt. */
  handSize: number;
}

export interface PartySeat {
  /** The account's user id. */
  id: string;
  name: string;
  /** Which of `COLORS` they play in. No two seats share one. */
  color: number;
  /** Ran out of time, or left during a match. Their turns are played for them after a short wait. */
  away: boolean;
  /** Left during a match. The seat goes when the room returns to the lobby. */
  left: boolean;
}

/** `auto` marks a turn that was played for someone who ran out of time. */
export type PartyMove =
  | { type: "open"; settings: PartySettings }
  | { type: "join"; seat: string; name: string }
  | { type: "color"; seat: string; color: number }
  | { type: "leave" | "away" | "back"; seat: string }
  /** Draft XI only. Anyone playing can do either. */
  | { type: "pause" | "resume"; seat: string }
  /** Seat ids in playing order, after the toss. The seed deals the cards or draws the grid. */
  | { type: "start"; order: string[]; seed: number }
  | { type: "lobby" }
  /** The host ended a match early, for everyone. It has no result. */
  | { type: "stop"; seat: string }
  /** The game, format or turn time for the matches from here on. */
  | { type: "settings"; settings: PartySettings }
  // Draft XI
  | ({ type: "roll" | "reroll" } & RolledTeam)
  | { type: "pick"; player: SeasonPlayer; positionId: string; auto?: boolean }
  | { type: "skip"; auto?: boolean }
  // Trump Cards
  | { type: "call"; stat: TrumpStatId; auto?: boolean }
  /** Also turns to the next round of Card Clash. */
  | { type: "next" }
  // Card Clash. Only whoever leads the round names a stat.
  | { type: "play"; /** Missing in rooms from when cards were played in turn, which have to replay as they were played. */ seat?: string; cardId: string; stat: TrumpStatId | null; auto?: boolean }
  // Noughts & Crosses
  | { type: "answer"; cell: number; playerId: string }
  | { type: "pass"; auto?: boolean }
  // Auction Room
  | { type: "lot"; player: SeasonPlayer }
  | { type: "bid"; seat: string; amount: number }
  | { type: "drop"; seat: string }
  /** Within their own squad. `to` is a place or the bench. */
  | { type: "move"; seat: string; playerId: string; to: string; /** Missing in rooms from before arranged squads were kept, which have to replay as they were played. */ keep?: boolean }
  | { type: "hammer" }
  /** The buying ended with places still open. */
  | { type: "close" }
  /** Happy with their final XI. */
  | { type: "ready"; seat: string }
  // Who Am I?
  | { type: "mystery"; sealed: string; clue: string; /** Jersey Number only. */ shirt?: Shirt }
  | { type: "clue"; clue: string }
  | { type: "buzz"; seat: string }
  /** `answer` is there when the guess is right. `name` is null when time ran out. */
  | { type: "guess"; name: string | null; answer?: Mystery }
  | { type: "reveal"; answer: Mystery }
  /** Also ends an auction, when the XIs are in. */
  | { type: "finish" };

export interface PartyEntry {
  /** Server time. */
  at: string;
  moves: PartyMove[];
}

export interface PartyRoom {
  code: string;
  settings: PartySettings;
  /** In joining order. */
  seats: PartySeat[];
  /** Null in the lobby. */
  match: Match | null;
  /** The seat playing each side of `match`. */
  order: string[];
  /** When the clock started on the current turn, not counting time it was stopped. Rolling does not restart it. */
  turnStartedAt: string;
  /** The clock stands still until then, so nobody pays for the time a turn or a roll takes to reach them. */
  clockHeldUntil: string;
  /** Who stopped the match, and when. Nobody can play until somebody resumes it. */
  paused: { seat: string; at: string } | null;
  /** Who won the last toss, so that nobody starts twice running. */
  started: string | null;
  /** How many matches this room has started. */
  matches: number;
  /** Who has been the mystery player in this room, so nobody comes up twice. */
  asked: string[];
}

/** What a phone may ask the server to do. `turn` is the `actionKey` the player was looking at. */
export type PartyAction =
  | { type: "start" | "leave" | "back" | "lobby" }
  | { type: "stop" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "join"; name: string }
  | { type: "color"; color: number }
  | { type: "settings"; settings: PartySettings }
  | { type: "roll" | "reroll" | "skip" | "next" | "pass" | "timeout"; turn: string }
  | { type: "pick"; turn: string; playerKey: string; positionId: string }
  | { type: "call"; turn: string; stat: TrumpStatId }
  | { type: "play"; turn: string; cardId: string; stat: TrumpStatId | null }
  | { type: "answer"; turn: string; cell: number; playerId: string }
  | { type: "buzz"; turn: string }
  | { type: "drop"; turn: string }
  | { type: "ready"; turn: string }
  | { type: "bid"; turn: string; amount: number }
  /** Belongs to no turn: an XI can be rearranged at any time. */
  | { type: "move"; playerId: string; to: string }
  | { type: "guess"; turn: string; playerId: string };

export function parseAction(raw: unknown): PartyAction | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { type, turn, name, playerKey, positionId, stat, cell, playerId, color, settings, amount, to, cardId } = raw as Record<string, unknown>;
  if (type === "start" || type === "leave" || type === "back" || type === "lobby" || type === "stop" || type === "pause" || type === "resume") return { type };
  if (type === "join") return typeof name === "string" ? { type, name } : null;
  if (type === "color") return isColor(color) ? { type, color } : null;
  if (type === "settings") {
    const parsed = parseSettings(settings);
    return parsed && { type, settings: parsed };
  }
  if (type === "move") return typeof playerId === "string" && typeof to === "string" ? { type, playerId, to } : null;
  if (typeof turn !== "string") return null;
  switch (type) {
    case "roll":
    case "reroll":
    case "skip":
    case "next":
    case "pass":
    case "timeout":
    case "buzz":
    case "drop":
    case "ready":
      return { type, turn };
    case "bid":
      return isBid(amount) ? { type, turn, amount } : null;
    case "guess":
      return typeof playerId === "string" ? { type, turn, playerId } : null;
    case "pick":
      return typeof playerKey === "string" && typeof positionId === "string" ? { type, turn, playerKey, positionId } : null;
    case "call": {
      const known = TRUMP_STATS.find((s) => s.id === stat);
      return known ? { type, turn, stat: known.id } : null;
    }
    case "play": {
      return typeof cardId === "string" && (stat === null || isStat(stat)) ? { type, turn, cardId, stat } : null;
    }
    case "answer":
      return typeof playerId === "string" && Number.isInteger(cell) && (cell as number) >= 0 && (cell as number) < 9
        ? { type, turn, cell: cell as number, playerId }
        : null;
    default:
      return null;
  }
}

export class PartyRuleError extends Error {}

/** No vowels, so codes never spell a word, and nothing that looks like something else. */
const CODE_LETTERS = "BCDFGHJKMNPQRSTVWXYZ";

export const partyCode = (pick: (max: number) => number) =>
  Array.from({ length: PARTY.codeLength }, () => CODE_LETTERS[pick(CODE_LETTERS.length)]).join("");

/** The code as typed or pasted, tidied up. Null when it cannot be one. */
export function parseCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[\s-]/g, "");
  return code.length === PARTY.codeLength && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : null;
}

/** `stored` also takes a time that Card Clash no longer offers, so that rooms opened with one still work. */
export function parseSettings(raw: unknown, stored = false): PartySettings | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { game, format, hideRatings, turnSeconds, callsEach, rounds: rawRounds, handSize: rawHand } = raw as Record<string, unknown>;
  if (!isGame(game) || !isFormat(format) || typeof hideRatings !== "boolean") return null;
  const times = stored && game === "clash" ? [...CLASH.roundSeconds, ...PARTY.turnSeconds] : GAMES[game].time.options;
  const seconds = times.find((s) => s === turnSeconds);
  // Rooms opened before Who Am I? existed don't say.
  const rounds = WHOAMI.roundOptions.find((n) => n === (rawRounds ?? WHOAMI.defaultRounds));
  // The same goes for Card Clash.
  const handSize = rawHand ?? CLASH.defaultHand;
  return seconds && rounds && isCalls(callsEach) && isHandSize(handSize) ? { game, format: formatFor(game, format), hideRatings, turnSeconds: seconds, callsEach, rounds, handSize: game === "ring" ? Math.min(handSize, maxHandIn(game)) : handSize } : null;
}

export const seatOf = (room: PartyRoom, id: string | null) => room.seats.find((s) => s.id === id) ?? null;

/** The colour of each side of the match. */
export const sideColors = (room: PartyRoom) => room.order.map((id) => seatOf(room, id)!.color);

/** The first person still in the room runs it. */
export const hostOf = (room: PartyRoom): PartySeat | null => room.seats.find((s) => !s.left) ?? null;

export const isPlaying = (room: PartyRoom) => room.match?.session.status === "in-progress";

/** The seat that must act, or null when nothing is being played. */
export function seatOnClock(room: PartyRoom): PartySeat | null {
  const side = room.match && sideOnClock(room.match);
  return side === null ? null : seatOf(room, room.order[side]);
}

/** Everyone the match is waiting for: more than one while cards are chosen in Card Clash. Empty in an auction and in Who Am I?, which keep time themselves. */
export function seatsWaiting(room: PartyRoom): PartySeat[] {
  if (room.match && isClash(room.match) && isPlaying(room) && !cardsShown(room.match)) return sidesToPlay(room.match.session).map((side) => seatOf(room, room.order[side])!);
  const seat = seatOnClock(room);
  return seat ? [seat] : [];
}

/** When the current turn runs out, in milliseconds since 1970. Null when nothing is being played. */
export function turnDeadline(room: PartyRoom): number | null {
  if (!isPlaying(room)) return null;
  const match = room.match!;
  if (isQuiz(match)) return Date.parse(match.session.endsAt);
  if (match.game === "auction") {
    const { lot, choosing } = match.session;
    const ends = choosing?.endsAt ?? lot?.closesAt;
    return ends ? Date.parse(ends) : null;
  }
  const waiting = seatsWaiting(room);
  if (!room.match || waiting.length === 0) return null;
  const seconds = waiting.every((s) => s.away) ? PARTY.awaySeconds : cardsShown(room.match) ? PARTY.revealSeconds : room.settings.turnSeconds;
  return Date.parse(room.turnStartedAt) + seconds * 1000;
}

/** When the server will act on the clock running out. Never while the match is paused. A bid or a card that left in time may still be on its way. */
export function timeUpAt(room: PartyRoom): number | null {
  if (room.paused) return null;
  const deadline = turnDeadline(room);
  if (deadline === null || !room.match) return null;
  if (room.match.game === "auction") return deadline + AUCTION.graceMs;
  return isClash(room.match) && !cardsShown(room.match) ? deadline + CLASH.graceMs : deadline;
}

const later = (at: string, seconds: number) => new Date(Date.parse(at) + seconds * 1000).toISOString();

/** Starts the clock on a new turn, once it has had time to reach the player's phone. */
function beginTurn(room: PartyRoom, at: string, hold: number = PARTY.handoverSeconds): PartyRoom {
  // Nobody is waiting to act for an away player, and turned-over cards are only there to be read.
  const wait = seatsWaiting(room).some((s) => !s.away) && !cardsShown(room.match!);
  const start = wait ? later(at, hold) : at;
  return { ...room, turnStartedAt: start, clockHeldUntil: start };
}

/** Stops the clock while a roll is shown. What was left on it stays the same. */
function holdForRoll(room: PartyRoom, at: string): PartyRoom {
  const from = Math.max(Date.parse(at), Date.parse(room.clockHeldUntil));
  const until = Math.max(from, Date.parse(at) + PARTY.rollSeconds * 1000);
  return { ...room, turnStartedAt: later(room.turnStartedAt, (until - from) / 1000), clockHeldUntil: new Date(until).toISOString() };
}

/** What was on the clock when the match was paused is still on it, after a moment for everyone to look up. */
function resume(room: PartyRoom, at: string): PartyRoom {
  const used = Math.max(Date.parse(room.paused!.at), Date.parse(room.clockHeldUntil)) - Date.parse(room.turnStartedAt);
  const start = later(at, PARTY.handoverSeconds);
  return { ...room, paused: null, turnStartedAt: later(start, -used / 1000), clockHeldUntil: start };
}

/**
 * Names the exact decision being made, so that a double tap, or a tap that crosses with the timer,
 * cannot act on the next one.
 */
export function turnKey(room: PartyRoom): string | null {
  const { match, matches } = room;
  if (!match || !isPlaying(room)) return null;
  if (match.game === "noughts") return `${matches}:${match.session.turns.length}`;
  if (match.game === "auction" && match.session.choosing) return `${matches}:xi`;
  if (match.game === "auction") return `${matches}:${match.session.sales.length}:${match.session.lot?.bids ?? "none"}`;
  if (isQuiz(match)) {
    const round = whoRound(match.session);
    return `${matches}:${match.session.rounds.length}:${round?.clues.length}:${round?.wrong.length}:${whoPhase(match.session)}`;
  }
  if (match.game === "trumps") return `${matches}:${match.session.rounds.length}:${currentRound(match.session).stat ? "shown" : "call"}`;
  if (isClash(match)) return `${matches}:${match.session.rounds.length}:${roundShown(match.session) ? "shown" : "choose"}`;
  return `${matches}:${match.session.turns.length}:${match.session.sides[activeSide(match.session)!].draft.rolls.length}`;
}

/**
 * The decision an action belongs to. Buzzing, bidding and passing on a player stand for the whole
 * round, because a clue or someone else's bid may cross with them.
 */
export function actionKey(room: PartyRoom, type: PartyAction["type"]): string | null {
  const { match, matches } = room;
  if (match && isPlaying(room)) {
    if (type === "buzz" && isQuiz(match)) return `${matches}:${match.session.rounds.length}`;
    if ((type === "bid" || type === "drop") && match.game === "auction") return `${matches}:${match.session.sales.length}`;
  }
  return turnKey(room);
}

const WRONG_GAME = "That move belongs to another game.";
const draftOf = (room: PartyRoom): DuelSession => {
  if (room.match?.game !== "draft") throw new PartyRuleError(WRONG_GAME);
  return room.match.session;
};
const trumpsOf = (room: PartyRoom): TrumpSession => {
  if (room.match?.game !== "trumps") throw new PartyRuleError(WRONG_GAME);
  return room.match.session;
};
const clashOf = (room: PartyRoom): ClashSession => {
  if (!room.match || !isClash(room.match)) throw new PartyRuleError(WRONG_GAME);
  return room.match.session;
};
const noughtsOf = (room: PartyRoom): NoughtsSession => {
  if (room.match?.game !== "noughts") throw new PartyRuleError(WRONG_GAME);
  return room.match.session;
};

const auctionOf = (room: PartyRoom): AuctionSession => {
  if (room.match?.game !== "auction") throw new PartyRuleError(WRONG_GAME);
  return room.match.session;
};
const whoOf = (room: PartyRoom): WhoSession => {
  if (!room.match || !isQuiz(room.match)) throw new PartyRuleError(WRONG_GAME);
  return room.match.session;
};
const sideOf = (room: PartyRoom, seat: string): number => {
  const side = room.order.indexOf(seat);
  if (side < 0) throw new PartyRuleError("You're not in this match.");
  return side;
};

const people = new WeakMap<CardSet, Map<string, CardPlayer>>();
/** Someone in a card set, by id. */
export function personIn(set: CardSet, id: string): CardPlayer {
  let byId = people.get(set);
  if (!byId) {
    byId = new Map(groupPlayers(set.cards).map((p) => [p.id, p]));
    people.set(set, byId);
  }
  const person = byId.get(id);
  if (!person) throw new PartyRuleError("Unknown player.");
  return person;
}

/** The career cards, which every cricket game but the two drafts is played with. */
export const needsCards = ({ game }: PartySettings) => game !== "draft" && game !== "auction" && game !== "ring";
/** Where to find the cards of a format. A room can change format between matches. Null while they load. */
export type CardSource = (format: Format) => CardSet | null;
const cardsOf = (room: PartyRoom, cards: CardSource): CardSet => {
  const set = cards(room.settings.format);
  if (!set) throw new PartyRuleError("The cards haven't loaded.");
  return set;
};

/** The formats whose cards a room needs: for every match so far, and the one being set up. */
export function cardFormats(entries: PartyEntry[]): { played: Format[]; next: Format | null } {
  const played = new Set<Format>();
  let next: Format | null = null;
  for (const move of entries.flatMap((e) => e.moves)) {
    if (move.type === "open" || move.type === "settings") next = needsCards(move.settings) ? move.settings.format : null;
    else if (move.type === "start" && next) played.add(next);
  }
  return { played: [...played], next };
}

export const sameSettings = (a: PartySettings, b: PartySettings) => (Object.keys(a) as (keyof PartySettings)[]).every((k) => a[k] === b[k]);

const mapSeat = (room: PartyRoom, id: string, change: Partial<PartySeat>): PartyRoom => {
  if (!seatOf(room, id)) throw new PartyRuleError("You're not in this room.");
  return { ...room, seats: room.seats.map((s) => (s.id === id ? { ...s, ...change } : s)) };
};

/** Two people with the same name get told apart by a number. */
function freeName(room: PartyRoom, raw: string): string {
  const name = cleanName(raw, "Player");
  const taken = new Set(room.seats.map((s) => s.name.toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${name} (${n})`;
  return free;
}

function startMatch(room: PartyRoom, id: string, seed: number, names: string[], at: string, cards: CardSource): Match {
  const { game, format, hideRatings, callsEach, rounds, handSize, turnSeconds } = room.settings;
  // The server draws every roll and records it, so a draft never uses its seed.
  if (game === "draft") return { game, session: createDuel(id, 0, names, at, { format, hideRatings }) };
  if (game === "auction") return { game, session: createAuction(id, names, at, { format }) };
  if (game === "whoami" || game === "jersey") return { game, session: createWho(id, names, at, { format, rounds, clueSeconds: turnSeconds }) };
  if (game === "trumps") return { game, session: createTrumps(id, seed, names, cardsOf(room, cards).cards, at, { format, callsEach }) };
  if (game === "ring") return { game, session: createClash(id, seed, names, null, at, { format, handSize }) };
  if (game === "clash") return { game, session: createClash(id, seed, names, cardsOf(room, cards).cards, at, { format, handSize }) };
  return { game, session: createNoughts(id, seed, names, cardsOf(room, cards), at, format) };
}

const toLobby = (room: PartyRoom): PartyRoom => ({
  ...room,
  match: null,
  order: [],
  paused: null,
  seats: room.seats.filter((s) => !s.left).map((s) => ({ ...s, away: false })),
});

/** Throws a rule error when the move is not allowed. */
export function applyMove(room: PartyRoom, move: PartyMove, at: string, cards: CardSource = () => null): PartyRoom {
  const draft = (session: DuelSession): PartyRoom => ({ ...room, match: { game: "draft", session } });
  const auction = (session: AuctionSession): PartyRoom => ({ ...room, match: { game: "auction", session }, clockHeldUntil: session.lot?.opensAt ?? at });
  const quiz = room.match?.game === "jersey" ? "jersey" : "whoami";
  const clash = room.match?.game === "ring" ? "ring" : "clash";
  const who = (session: WhoSession, answer?: Mystery): PartyRoom => ({ ...room, match: { game: quiz, session }, clockHeldUntil: at, asked: answer ? [...room.asked, answer.playerId] : room.asked });
  if (room.paused && (move.type === "roll" || move.type === "reroll" || move.type === "pick" || move.type === "skip")) throw new PartyRuleError("The draft is paused.");
  switch (move.type) {
    case "open":
      throw new PartyRuleError("This room is already open.");
    case "join": {
      const { maxPlayers, name } = GAMES[room.settings.game];
      if (room.match) throw new PartyRuleError("This match has already started. You can join the next one.");
      if (seatOf(room, move.seat)) throw new PartyRuleError("You're already in this room.");
      if (room.seats.length >= maxPlayers) throw new PartyRuleError(`This room is full. ${name} is for up to ${maxPlayers} players.`);
      return { ...room, seats: [...room.seats, { id: move.seat, name: freeName(room, move.name), color: freeColor(room.seats.map((s) => s.color)), away: false, left: false }] };
    }
    case "color": {
      if (room.match) throw new PartyRuleError("You can change colour before the next match.");
      const holder = room.seats.find((s) => s.color === move.color && s.id !== move.seat);
      if (holder) throw new PartyRuleError(`${holder.name} has ${COLORS[move.color].toLowerCase()}. Pick another colour.`);
      return mapSeat(room, move.seat, { color: move.color });
    }
    case "leave":
      // Once a match has begun the seat stays, because it is part of the result.
      return room.match ? mapSeat(room, move.seat, { away: true, left: true }) : { ...room, seats: room.seats.filter((s) => s.id !== move.seat) };
    case "away":
      return mapSeat(room, move.seat, { away: true });
    case "back": {
      if (!seatOf(room, move.seat)?.away) throw new PartyRuleError("You're already back.");
      const mine = seatOnClock(room)?.id === move.seat;
      const back = mapSeat(room, move.seat, { away: false, left: false });
      return mine ? beginTurn(back, at) : back;
    }
    case "start": {
      if (room.match) throw new PartyRuleError("The match has already started.");
      const seats = move.order.map((id) => seatOf(room, id));
      if (seats.length !== room.seats.length || new Set(move.order).size !== seats.length || seats.includes(null))
        throw new PartyRuleError("The players changed. Try again.");
      const { minPlayers } = GAMES[room.settings.game];
      if (seats.length < minPlayers) throw new PartyRuleError(`You need at least ${minPlayers} players.`);
      const matches = room.matches + 1;
      const match = startMatch(room, `${room.code}-${matches}`, move.seed, seats.map((s) => s!.name), at, cards);
      if (!hasToss(match.game)) return beginTurn({ ...room, match, order: move.order, matches }, at);
      return beginTurn({ ...room, match, order: move.order, matches, started: move.order[0] }, at, PARTY.tossSeconds);
    }
    case "lobby":
      if (!room.match || isPlaying(room)) throw new PartyRuleError("Finish this match first.");
      return toLobby(room);
    case "stop":
      if (!isPlaying(room)) throw new PartyRuleError("This match is already over.");
      return toLobby(room);
    case "settings": {
      if (room.match) throw new PartyRuleError("You can change the game before the next match.");
      const { name, maxPlayers } = GAMES[move.settings.game];
      if (room.seats.length > maxPlayers) throw new PartyRuleError(`${name} is for up to ${maxPlayers} players, and there are ${room.seats.length} of you.`);
      return { ...room, settings: move.settings };
    }
    case "pause":
      draftOf(room);
      if (!isPlaying(room)) throw new PartyRuleError("This match is over.");
      if (room.paused) throw new PartyRuleError("The draft is already paused.");
      sideOf(room, move.seat);
      return { ...room, paused: { seat: move.seat, at } };
    case "resume":
      if (!room.paused) throw new PartyRuleError("The draft isn't paused.");
      sideOf(room, move.seat);
      return resume(room, at);
    case "roll":
    case "reroll":
      return holdForRoll(draft(duelRecordRoll(draftOf(room), move, at, move.type === "reroll")), at);
    case "pick":
      return beginTurn(draft(duelSelect(draftOf(room), move.player, move.positionId, at)), at);
    case "skip":
      // The server only records a skip after checking that nobody in the pool fits.
      return beginTurn(draft(duelSkip(draftOf(room), [], at)), at);
    case "call":
      return beginTurn({ ...room, match: { game: "trumps", session: callStat(trumpsOf(room), move.stat, at) } }, at);
    case "play": {
      const s = clashOf(room);
      const side = move.seat === undefined ? sidesToPlay(s)[0] : sideOf(room, move.seat);
      const session = playCard(s, side, move.cardId, move.stat, at);
      const next: PartyRoom = { ...room, match: { game: clash, session } };
      // One clock for the whole round, however many cards are down.
      return roundShown(session) ? beginTurn(next, at) : next;
    }
    case "next":
      if (room.match && isClash(room.match)) return beginTurn({ ...room, match: { game: clash, session: advanceClash(room.match.session, at) } }, at);
      return beginTurn({ ...room, match: { game: "trumps", session: advance(trumpsOf(room), at) } }, at);
    case "answer": {
      const session = answer(noughtsOf(room), move.cell, personIn(cardsOf(room, cards), move.playerId), at);
      return beginTurn({ ...room, match: { game: "noughts", session } }, at);
    }
    case "pass":
      return beginTurn({ ...room, match: { game: "noughts", session: pass(noughtsOf(room), at) } }, at);
    case "lot":
      return auction(openLot(auctionOf(room), move.player, room.settings.turnSeconds, at));
    case "bid":
      return auction(placeBid(auctionOf(room), sideOf(room, move.seat), move.amount, at));
    case "drop":
      return auction(dropOut(auctionOf(room), sideOf(room, move.seat), at));
    case "move":
      return auction(movePlayer(auctionOf(room), sideOf(room, move.seat), move.playerId, move.to, at, move.keep ?? false));
    case "hammer":
      return auction(hammer(auctionOf(room), at));
    case "ready":
      return auction(confirmXi(auctionOf(room), sideOf(room, move.seat), at));
    case "close":
      return auction(closeAuction(auctionOf(room), at));
    case "mystery":
      return who(openRound(whoOf(room), move.sealed, move.clue, at, move.shirt));
    case "clue":
      return who(addClue(whoOf(room), move.clue, at));
    case "buzz":
      return who(buzz(whoOf(room), sideOf(room, move.seat), at));
    case "guess":
      return who(guess(whoOf(room), move.name, move.answer ?? null, at), move.answer);
    case "reveal":
      return who(reveal(whoOf(room), move.answer, at), move.answer);
    case "finish":
      if (room.match?.game === "auction") return auction(finishAuction(room.match.session, at));
      return who(finishWho(whoOf(room), at));
  }
}

/** What a room was opened with, or null when the entries make no sense. */
export function settingsOf(entries: PartyEntry[]): PartySettings | null {
  const open = entries[0]?.moves[0];
  return open?.type === "open" ? parseSettings(open.settings, true) : null;
}

/**
 * The room as it was after an entry. A long match has hundreds, so each new one is played on top of
 * the last instead of starting over. It works as long as the caller keeps the entries it has seen.
 */
const after = new WeakMap<PartyEntry, PartyRoom>();

/** The room after every entry so far. */
export function replay(code: string, entries: PartyEntry[], cards: CardSource = () => null): PartyRoom {
  const settings = settingsOf(entries);
  if (!settings) throw new PartyRuleError("This room can't be read.");
  const last = entries.findLastIndex((e) => after.get(e)?.code === code);
  const [first] = entries;
  const empty: PartyRoom = { code, settings, seats: [], match: null, order: [], turnStartedAt: first.at, clockHeldUntil: first.at, paused: null, started: null, matches: 0, asked: [] };
  let room = last < 0 ? empty : after.get(entries[last])!;
  for (let i = last + 1; i < entries.length; i++) {
    const { at, moves } = entries[i];
    room = (i === 0 ? moves.slice(1) : moves).reduce((r, move) => applyMove(r, move, at, cards), room);
    after.set(entries[i], room);
  }
  return room;
}

/** The roll waiting for the player on the clock, if any. */
export function partyRoll(room: PartyRoom) {
  if (room.match?.game !== "draft") return null;
  const side = activeSide(room.match.session);
  return side === null ? null : pendingRoll(room.match.session.sides[side].draft);
}
