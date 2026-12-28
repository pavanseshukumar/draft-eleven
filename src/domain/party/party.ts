/**
 * Party rooms: a versus game with everyone on their own phone, joined by a code.
 *
 * A room is a numbered list of entries that is only ever added to. The server checks each request
 * against the rules, then writes the next entry; every phone replays the same list to get the
 * same room. Two people acting at once compete for the same number, so only one of them succeeds.
 */
import { groupPlayers, type CardPlayer, type CardSet } from "../cards/cards";
import { COLORS, freeColor, isColor } from "../colors";
import { isFormat, type Format } from "../config/formats";
import { PARTY, TRUMPS } from "../config/game-config";
import { pendingRoll, type RolledTeam } from "../draft/draft";
import { activeSide, createDuel, duelRecordRoll, duelSelect, duelSkip, type DuelSession } from "../duel/duel";
import { cardsShown, GAMES, isGame, sideOnClock, type GameId, type Match } from "../match/match";
import { cleanName } from "../names";
import { answer, createNoughts, pass, type NoughtsSession } from "../noughts/noughts";
import { advance, callStat, createTrumps, currentRound, TRUMP_STATS, type TrumpSession, type TrumpStatId } from "../trumps/trumps";
import type { SeasonPlayer } from "../types";

export interface PartySettings {
  game: GameId;
  format: Format;
  turnSeconds: number;
  /** Snake Draft only. */
  hideRatings: boolean;
  /** Trump Cards only. */
  callsEach: number;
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
  /** Seat ids in playing order. The seed deals the cards or draws the grid. */
  | { type: "start"; order: string[]; seed: number }
  | { type: "lobby" }
  /** The game, format or turn time for the matches from here on. */
  | { type: "settings"; settings: PartySettings }
  // Snake Draft
  | ({ type: "roll" | "reroll" } & RolledTeam)
  | { type: "pick"; player: SeasonPlayer; positionId: string; auto?: boolean }
  | { type: "skip"; auto?: boolean }
  // Trump Cards
  | { type: "call"; stat: TrumpStatId; auto?: boolean }
  | { type: "next" }
  // Noughts & Crosses
  | { type: "answer"; cell: number; playerId: string }
  | { type: "pass"; auto?: boolean };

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
  /** How many matches this room has started. */
  matches: number;
}

/** What a phone may ask the server to do. `turn` is the `turnKey` the player was looking at. */
export type PartyAction =
  | { type: "start" | "leave" | "back" | "lobby" }
  | { type: "join"; name: string }
  | { type: "color"; color: number }
  | { type: "settings"; settings: PartySettings }
  | { type: "roll" | "reroll" | "skip" | "next" | "pass" | "timeout"; turn: string }
  | { type: "pick"; turn: string; playerKey: string; positionId: string }
  | { type: "call"; turn: string; stat: TrumpStatId }
  | { type: "answer"; turn: string; cell: number; playerId: string };

export function parseAction(raw: unknown): PartyAction | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { type, turn, name, playerKey, positionId, stat, cell, playerId, color, settings } = raw as Record<string, unknown>;
  if (type === "start" || type === "leave" || type === "back" || type === "lobby") return { type };
  if (type === "join") return typeof name === "string" ? { type, name } : null;
  if (type === "color") return isColor(color) ? { type, color } : null;
  if (type === "settings") {
    const parsed = parseSettings(settings);
    return parsed && { type, settings: parsed };
  }
  if (typeof turn !== "string") return null;
  switch (type) {
    case "roll":
    case "reroll":
    case "skip":
    case "next":
    case "pass":
    case "timeout":
      return { type, turn };
    case "pick":
      return typeof playerKey === "string" && typeof positionId === "string" ? { type, turn, playerKey, positionId } : null;
    case "call": {
      const known = TRUMP_STATS.find((s) => s.id === stat);
      return known ? { type, turn, stat: known.id } : null;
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

export function parseSettings(raw: unknown): PartySettings | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { game, format, hideRatings, turnSeconds, callsEach } = raw as Record<string, unknown>;
  if (!isGame(game) || !isFormat(format) || typeof hideRatings !== "boolean") return null;
  const seconds = PARTY.turnSeconds.find((s) => s === turnSeconds);
  const calls = TRUMPS.callOptions.find((n) => n === callsEach);
  return seconds && calls ? { game, format, hideRatings, turnSeconds: seconds, callsEach: calls } : null;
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

/** When the current turn runs out, in milliseconds since 1970. Null when nothing is being played. */
export function turnDeadline(room: PartyRoom): number | null {
  const seat = seatOnClock(room);
  if (!room.match || !seat) return null;
  const seconds = seat.away ? PARTY.awaySeconds : cardsShown(room.match) ? PARTY.revealSeconds : room.settings.turnSeconds;
  return Date.parse(room.turnStartedAt) + seconds * 1000;
}

const later = (at: string, seconds: number) => new Date(Date.parse(at) + seconds * 1000).toISOString();

/** Starts the clock on a new turn, once it has had time to reach the player's phone. */
function beginTurn(room: PartyRoom, at: string): PartyRoom {
  const seat = seatOnClock(room);
  // Nobody is waiting to act for an away player, and turned-over cards are only there to be read.
  const wait = seat && !seat.away && !cardsShown(room.match!);
  const start = wait ? later(at, PARTY.handoverSeconds) : at;
  return { ...room, turnStartedAt: start, clockHeldUntil: start };
}

/** Stops the clock while a roll is shown. What was left on it stays the same. */
function holdForRoll(room: PartyRoom, at: string): PartyRoom {
  const from = Math.max(Date.parse(at), Date.parse(room.clockHeldUntil));
  const until = Math.max(from, Date.parse(at) + PARTY.rollSeconds * 1000);
  return { ...room, turnStartedAt: later(room.turnStartedAt, (until - from) / 1000), clockHeldUntil: new Date(until).toISOString() };
}

/**
 * Names the exact decision being made, so that a double tap, or a tap that crosses with the timer,
 * cannot act on the next one.
 */
export function turnKey(room: PartyRoom): string | null {
  const { match, matches } = room;
  if (!match || !isPlaying(room)) return null;
  if (match.game === "noughts") return `${matches}:${match.session.turns.length}`;
  if (match.game === "trumps") return `${matches}:${match.session.rounds.length}:${currentRound(match.session).stat ? "shown" : "call"}`;
  return `${matches}:${match.session.turns.length}:${match.session.sides[activeSide(match.session)!].draft.rolls.length}`;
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
const noughtsOf = (room: PartyRoom): NoughtsSession => {
  if (room.match?.game !== "noughts") throw new PartyRuleError(WRONG_GAME);
  return room.match.session;
};

const people = new WeakMap<CardSet, Map<string, CardPlayer>>();
function personIn(set: CardSet, id: string): CardPlayer {
  let byId = people.get(set);
  if (!byId) {
    byId = new Map(groupPlayers(set.cards).map((p) => [p.id, p]));
    people.set(set, byId);
  }
  const person = byId.get(id);
  if (!person) throw new PartyRuleError("Unknown player.");
  return person;
}

/** The career cards, which Trump Cards and Noughts & Crosses are played with. */
export const needsCards = (settings: PartySettings) => settings.game !== "draft";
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
  const { game, format, hideRatings, callsEach } = room.settings;
  // The server draws every roll and records it, so a draft never uses its seed.
  if (game === "draft") return { game, session: createDuel(id, 0, names, at, { format, hideRatings }) };
  if (game === "trumps") return { game, session: createTrumps(id, seed, names, cardsOf(room, cards).cards, at, { format, callsEach }) };
  return { game, session: createNoughts(id, seed, names, cardsOf(room, cards), at, format) };
}

/** Throws a rule error when the move is not allowed. */
export function applyMove(room: PartyRoom, move: PartyMove, at: string, cards: CardSource = () => null): PartyRoom {
  const draft = (session: DuelSession): PartyRoom => ({ ...room, match: { game: "draft", session } });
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
      return beginTurn({ ...room, match, order: move.order, matches }, at);
    }
    case "lobby":
      if (!room.match || isPlaying(room)) throw new PartyRuleError("Finish this match first.");
      return { ...room, match: null, order: [], seats: room.seats.filter((s) => !s.left).map((s) => ({ ...s, away: false })) };
    case "settings": {
      if (room.match) throw new PartyRuleError("You can change the game before the next match.");
      const { name, maxPlayers } = GAMES[move.settings.game];
      if (room.seats.length > maxPlayers) throw new PartyRuleError(`${name} is for up to ${maxPlayers} players, and there are ${room.seats.length} of you.`);
      return { ...room, settings: move.settings };
    }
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
    case "next":
      return beginTurn({ ...room, match: { game: "trumps", session: advance(trumpsOf(room), at) } }, at);
    case "answer": {
      const session = answer(noughtsOf(room), move.cell, personIn(cardsOf(room, cards), move.playerId), at);
      return beginTurn({ ...room, match: { game: "noughts", session } }, at);
    }
    case "pass":
      return beginTurn({ ...room, match: { game: "noughts", session: pass(noughtsOf(room), at) } }, at);
  }
}

/** What a room was opened with, or null when the entries make no sense. */
export function settingsOf(entries: PartyEntry[]): PartySettings | null {
  const open = entries[0]?.moves[0];
  return open?.type === "open" ? parseSettings(open.settings) : null;
}

/** The room after every entry so far. */
export function replay(code: string, entries: PartyEntry[], cards: CardSource = () => null): PartyRoom {
  const settings = settingsOf(entries);
  if (!settings) throw new PartyRuleError("This room can't be read.");
  const [first, ...rest] = entries;
  const empty: PartyRoom = { code, settings, seats: [], match: null, order: [], turnStartedAt: first.at, clockHeldUntil: first.at, matches: 0 };
  return [{ at: first.at, moves: first.moves.slice(1) }, ...rest].reduce(
    (room, entry) => entry.moves.reduce((r, move) => applyMove(r, move, entry.at, cards), room),
    empty,
  );
}

/** The roll waiting for the player on the clock, if any. */
export function partyRoll(room: PartyRoom) {
  if (room.match?.game !== "draft") return null;
  const side = activeSide(room.match.session);
  return side === null ? null : pendingRoll(room.match.session.sides[side].draft);
}
