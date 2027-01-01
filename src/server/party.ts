import "server-only";

import { randomInt } from "node:crypto";
import { AuctionRuleError, canBid, isChoosing } from "@/domain/auction/auction";
import { bestPlay, ClashRuleError, sidesToPlay } from "@/domain/clash/clash";
import { PARTY, WHOAMI } from "@/domain/config/game-config";
import { DraftRuleError } from "@/domain/draft/draft";
import { activeSide, DuelRuleError, duelCanSkip, duelEvaluate, duelReroll, duelRoll, pendingRollFor, type DuelSession } from "@/domain/duel/duel";
import { cardsShown, hasToss, historyEntry, isClash, isQuiz, type HistoryEntry } from "@/domain/match/match";
import { NoughtsRuleError } from "@/domain/noughts/noughts";
import {
  actionKey,
  applyMove,
  hostOf,
  isPlaying,
  partyCode,
  partyRoll,
  personIn,
  PartyRuleError,
  replay,
  sameSettings,
  seatOf,
  seatOnClock,
  settingsOf,
  timeUpAt,
  turnKey,
  type PartyAction,
  type PartyEntry,
  type PartyMove,
  type PartyRoom,
  type PartySettings,
} from "@/domain/party/party";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { callBlocked, currentRound, TRUMP_STATS, TrumpRuleError, type TrumpSession, type TrumpStatId } from "@/domain/trumps/trumps";
import type { Emoji, Reaction } from "@/domain/party/reactions";
import type { SeasonPlayer } from "@/domain/types";
import { lockedOut, whoPhase, whoRound, WhoRuleError, type Mystery } from "@/domain/whoami/whoami";
import { availableFormats, getCardSet, getDataset, getMysteries } from "./dataset";
import { dbCreate, dbGet, dbUpdate, firebaseConfigured } from "./firebase";
import { drawLot } from "./lots";
import { seal, unseal } from "./seal";

/** Where rooms are kept: a numbered list of entries per room. */
export interface PartyLog {
  /** Null when there is no such room. */
  read(code: string): Promise<PartyEntry[] | null>;
  /** Writes entry number `index`. False when it has already been written. */
  append(code: string, index: number, entry: PartyEntry): Promise<boolean>;
  /** Replaces someone's last reaction. It is not part of the log, so it never holds up a move. */
  react(code: string, seat: string, reaction: Reaction): Promise<void>;
  /** Deletes a room. */
  remove(code: string): Promise<void>;
  /** Adds a finished match to each player's history. Keys are user ids. */
  record(results: Record<string, HistoryEntry>): Promise<void>;
}

export class RoomNotFoundError extends Error {}

export const isRuleError = (e: unknown): e is Error =>
  [PartyRuleError, DuelRuleError, DraftRuleError, TrumpRuleError, ClashRuleError, NoughtsRuleError, AuctionRuleError, WhoRuleError].some((type) => e instanceof type);

/** More than the six players who may all send a card in the last second. */
const MAX_ATTEMPTS = 10;
/** Rooms are remembered between requests to save a trip to the database, but not for long. */
const REMEMBER_MS = 10 * 60_000;
const REMEMBER_ROOMS = 200;

export function createPartyServer(log: PartyLog, clock: () => number = Date.now) {
  const remembered = new Map<string, { entries: PartyEntry[]; until: number }>();
  const remember = (code: string, entries: PartyEntry[]) => {
    remembered.delete(code);
    remembered.set(code, { entries, until: Date.now() + REMEMBER_MS });
    if (remembered.size > REMEMBER_ROOMS) remembered.delete(remembered.keys().next().value!);
  };
  /** What we last saw. Another copy of the server may have added to it since. */
  const recall = (code: string) => {
    const seen = remembered.get(code);
    remembered.delete(code);
    return seen && seen.until > Date.now() ? seen.entries : null;
  };

  /**
   * Check, then write the next entry. If someone else wrote it first, look again and decide afresh.
   * A remembered room can only be behind, never wrong: a write on top of an old one fails, and any
   * other answer it gives is checked against the database before it counts. When the phone has already
   * `seen` more entries than we remember, we skip the write that would be bound to fail.
   */
  async function commit(code: string, seen: number, decide: (room: PartyRoom, now: number) => PartyMove[]): Promise<number> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const last = recall(code);
      const old = last && last.length >= seen ? last : null;
      const entries = old ?? (await log.read(code));
      if (!entries || !settingsOf(entries)) throw new RoomNotFoundError("There is no room with that code. It may have closed.");
      const room = replay(code, entries, getCardSet);
      const now = clock();
      const at = new Date(now).toISOString();
      let moves: PartyMove[];
      let next: PartyRoom;
      try {
        moves = decide(room, now);
        next = moves.reduce((r, move) => applyMove(r, move, at, getCardSet), room);
      } catch (e) {
        if (old) continue;
        remember(code, entries);
        throw e;
      }
      if (moves.length === 0) {
        if (old) continue;
        remember(code, entries);
        return entries.length;
      }
      const entry: PartyEntry = { at, moves };
      if (await log.append(code, entries.length, entry)) {
        remember(code, [...entries, entry]);
        // A match that was stopped has no result to keep.
        const { match, order } = next;
        if (match && isPlaying(room) && !isPlaying(next)) {
          // The match is over either way, so a failure here must not look like a failed move.
          await log
            .record(Object.fromEntries(order.map((id, side) => [id, historyEntry(match, "party", side)])))
            .catch((e: Error) => console.error("Could not save a party result:", e.message));
        }
        return entries.length + 1;
      }
    }
    throw new PartyRuleError("The room is busy. Try again.");
  }

  return {
    /** Returns the new room's code. */
    async open(settings: PartySettings, seat: string, name: string): Promise<string> {
      const entry: PartyEntry = { at: new Date(clock()).toISOString(), moves: [{ type: "open", settings }, { type: "join", seat, name }] };
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const code = partyCode(randomInt);
        if (await log.append(code, 0, entry)) return code;
      }
      throw new PartyRuleError("Could not open a room. Try again.");
    },

    /** Deletes a room for its host. False when it isn't theirs, or has gone already. */
    async remove(code: string, seat: string): Promise<boolean> {
      const entries = await log.read(code);
      if (!entries || !settingsOf(entries)) return false;
      const room = replay(code, entries, getCardSet);
      const host = hostOf(room);
      // Once everyone has left, it belongs to whoever opened it.
      const opener = entries[0].moves.find((m) => m.type === "join")?.seat;
      if ((host?.id ?? opener) !== seat) return false;
      if (isPlaying(room) && room.seats.some((s) => s.id !== seat && !s.left)) throw new PartyRuleError("A match is being played there. Finish it first.");
      await log.remove(code);
      remembered.delete(code);
      return true;
    },

    /** Only for people in the room. */
    async react(code: string, seat: string, emoji: Emoji): Promise<void> {
      const seated = (entries: PartyEntry[] | null) => {
        const me = entries && settingsOf(entries) && seatOf(replay(code, entries, getCardSet), seat);
        return !!me && !me.left;
      };
      const last = recall(code);
      if (last) remember(code, last);
      // What we remember may be from before they joined.
      if (!seated(last) && !seated(await log.read(code))) throw new PartyRuleError("You're not in this room.");
      await log.react(code, seat, { emoji, at: clock() });
    },

    /** Returns how many entries the room has afterwards. `seen` is how many the phone knew of. */
    act: (code: string, seat: string, action: PartyAction, seen = 0) => commit(code, seen, (room, now) => movesFor(room, seat, action, now)),
  };
}

const poolFor = (room: PartyRoom, { franchiseId, season }: { franchiseId: string; season: number }): SeasonPlayer[] =>
  getDataset(room.settings.format).playerPool(franchiseId, season) ?? [];

/** Draw a roll under the normal draft rules, with fresh randomness each time. */
function draw(room: PartyRoom, duel: DuelSession, type: "roll" | "reroll", at: string): PartyMove {
  const { franchises, teamSeasons } = getDataset(room.settings.format).dataset;
  const side = activeSide(duel);
  const seeded = { ...duel, sides: duel.sides.map((s, i) => (i === side ? { ...s, draft: { ...s.draft, seed: randomInt(2 ** 32) } } : s)) };
  const next = (type === "roll" ? duelRoll : duelReroll)(seeded, franchises, teamSeasons, at);
  const { franchiseId, season, teamName } = pendingRollFor(next)!;
  return { type, franchiseId, season, teamName };
}

/** The stat on the caller's card that beats the most cards still in the deck. */
function bestCall(s: TrumpSession): TrumpStatId {
  const round = currentRound(s);
  const own = round.cards[round.players.indexOf(round.caller)];
  const beaten = ({ value, better }: (typeof TRUMP_STATS)[number]) =>
    s.deck.filter((c) => {
      const [a, b] = [value(own)!, value(c)];
      return b === null || (better === "high" ? a > b : a < b);
    }).length;
  return TRUMP_STATS.filter((stat) => callBlocked(s, stat.id) === null)
    .map((stat) => ({ id: stat.id, beaten: beaten(stat) }))
    .sort((a, b) => b.beaten - a.beaten)[0].id;
}

/** Rolls if they hadn't, then takes the best player who fits. */
function draftFor(room: PartyRoom, duel: DuelSession, at: string): PartyMove[] {
  const rolls: PartyMove[] = partyRoll(room) ? [] : [draw(room, duel, "roll", at)];
  const { match } = rolls.reduce((r, move) => applyMove(r, move, at), room);
  const rolled = match!.session as DuelSession;
  const best = duelEvaluate(rolled, poolFor(room, pendingRollFor(rolled)!))
    .filter((e) => e.available)
    .sort((a, b) => rateSeasonPlayer(b.sp).overall - rateSeasonPlayer(a.sp).overall)[0];
  return [...rolls, best ? { type: "pick", player: best.sp, positionId: best.openEligible[0].id, auto: true } : { type: "skip", auto: true }];
}

const after = (room: PartyRoom, moves: PartyMove[], at: string) => moves.reduce((r, move) => applyMove(r, move, at, getCardSet), room);

/** The sides whose players are still in the room. */
const present = (room: PartyRoom) => room.order.flatMap((id, side) => (seatOf(room, id)!.left ? [] : [side]));

/** Brings up the next player for sale, or ends the buying when nobody here has gaps or no player is left for them. */
function nextLot(room: PartyRoom): PartyMove[] {
  if (room.match?.game !== "auction" || room.match.session.status !== "in-progress" || room.match.session.choosing) return [];
  const player = drawLot(room.match.session, present(room));
  return [player ? { type: "lot", player } : { type: "close" }];
}

/** Adds the end of the match once everyone here has confirmed their XI. */
function settle(room: PartyRoom, moves: PartyMove[], at: string): PartyMove[] {
  const next = after(room, moves, at);
  const s = next.match?.game === "auction" ? next.match.session : null;
  return s?.choosing && !present(next).some((side) => isChoosing(s, side)) ? [...moves, { type: "finish" }] : moves;
}

const sell = (room: PartyRoom, at: string): PartyMove[] => settle(room, [{ type: "hammer" }, ...nextLot(after(room, [{ type: "hammer" }], at))], at);

/** A move in an auction. The lot ends early when nobody could or would bid higher. */
function inAuction(room: PartyRoom, moves: PartyMove[], at: string): PartyMove[] {
  const next = after(room, moves, at);
  const s = next.match!.game === "auction" ? next.match!.session : null;
  return s && !present(next).some((side) => canBid(s, side)) ? [...moves, ...sell(next, at)] : moves;
}

function nextMystery(room: PartyRoom): PartyMove {
  const all = getMysteries(room.settings.format, room.settings.game === "jersey");
  // Two players who shared a shirt would be the same question twice.
  const shirts = all.filter((m) => m.shirt && room.asked.includes(m.playerId)).map((m) => `${m.shirt!.team} ${m.shirt!.number}`);
  const fresh = all.filter((m) => !room.asked.includes(m.playerId) && !(m.shirt && shirts.includes(`${m.shirt.team} ${m.shirt.number}`)));
  const pick = (fresh.length > 0 ? fresh : all)[randomInt(fresh.length || all.length)];
  return { type: "mystery", sealed: seal(pick.playerId), clue: pick.clues[0], ...(pick.shirt && { shirt: pick.shirt }) };
}

/** The answer to the round being played. `accepts` has the ids of everyone who would be right: others may have worn the same shirt. */
function mysteryOf(room: PartyRoom): { answer: Mystery; clues: string[]; accepts: string[] } {
  const id = room.match && isQuiz(room.match) ? unseal(whoRound(room.match.session)!.sealed) : null;
  const found = getMysteries(room.settings.format, room.settings.game === "jersey").find((m) => m.playerId === id);
  if (!found) return { answer: { playerId: "", name: "Lost in the scorebook", line: "This round couldn't be finished." }, clues: [], accepts: [] };
  const { playerId, name, line, clues, alsoRight = [] } = found;
  return { answer: { playerId, name, line }, clues, accepts: [playerId, ...alsoRight] };
}

/** Takes a wrong answer, or none in time. The round ends when nobody is left to try. */
function missed(room: PartyRoom, name: string | null, at: string): PartyMove[] {
  const wrong: PartyMove = { type: "guess", name };
  const next = after(room, [wrong], at);
  const round = next.match && isQuiz(next.match) ? whoRound(next.match.session)! : null;
  return round && present(next).every((side) => lockedOut(round, side)) ? [wrong, { type: "reveal", answer: mysteryOf(room).answer }] : [wrong];
}

/** What happens by itself at the start of a match. */
const opening = (room: PartyRoom): PartyMove[] =>
  room.match?.game === "auction" ? nextLot(room) : room.match && isQuiz(room.match) ? [nextMystery(room)] : [];

/** The next step of a round of Who Am I? when its time is up. */
function whoTimeUp(room: PartyRoom, at: string): PartyMove[] {
  if (!room.match || !isQuiz(room.match)) return [];
  const s = room.match.session;
  switch (whoPhase(s)) {
    case "answering":
      return missed(room, null, at);
    case "reveal":
      return s.rounds.length >= s.length ? [{ type: "finish" }] : [nextMystery(room)];
    case "clues": {
      const { answer, clues } = mysteryOf(room);
      const shown = whoRound(s)!.clues.length;
      return shown < Math.min(WHOAMI.clues, clues.length) ? [{ type: "clue", clue: clues[shown] }] : [{ type: "reveal", answer }];
    }
  }
}

/** Finish the turn of someone who ran out of time. */
function playFor(room: PartyRoom, at: string): PartyMove[] {
  const match = room.match!;
  if (match.game === "auction") return match.session.choosing ? [{ type: "finish" }] : sell(room, at);
  if (isQuiz(match)) return whoTimeUp(room, at);
  // Turning to the next round is not a decision, so nobody is marked away for leaving it.
  if (cardsShown(match)) return [{ type: "next" }];
  if (isClash(match)) {
    // Everyone who hasn't put a card down, at once.
    return sidesToPlay(match.session).flatMap((side): PartyMove[] => {
      const { id, away } = seatOf(room, room.order[side])!;
      const play: PartyMove = { type: "play", seat: id, ...bestPlay(match.session, side), auto: true };
      return away ? [play] : [play, { type: "away", seat: id }];
    });
  }
  const seat = seatOnClock(room)!;
  const moves: PartyMove[] =
    match.game === "draft"
      ? draftFor(room, match.session, at)
      : match.game === "trumps"
        ? [{ type: "call", stat: bestCall(match.session), auto: true }]
        : [{ type: "pass", auto: true }];
  return seat.away ? moves : [...moves, { type: "away", seat: seat.id }];
}

/** The order of play, or the deal, must not be guessable. */
function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A new order of play. Where someone goes first, nobody does so twice running. */
function toss(room: PartyRoom): string[] {
  const order = shuffled(room.seats.map((s) => s.id));
  if (hasToss(room.settings.game) && order.length > 1 && order[0] === room.started) {
    const other = 1 + randomInt(order.length - 1);
    [order[0], order[other]] = [order[other], order[0]];
  }
  return order;
}

/** What an action does to the room, or a rule error. An empty list means there is nothing to do. */
function movesFor(room: PartyRoom, seat: string, action: PartyAction, now: number): PartyMove[] {
  const at = new Date(now).toISOString();
  const me = seatOf(room, seat);
  // Tapping a link twice, or joining from a second device, is not a mistake.
  if (action.type === "join") return me && !me.left ? [] : me ? [{ type: "back", seat }] : [{ type: "join", seat, name: action.name }];
  if (!me) throw new PartyRuleError("You're not in this room.");

  switch (action.type) {
    case "leave":
    case "back":
      return [{ type: action.type, seat }];
    case "color":
      return me.color === action.color ? [] : [{ type: "color", seat, color: action.color }];
    case "start": {
      if (hostOf(room)?.id !== seat) throw new PartyRuleError("Only the host can start the match.");
      const start: PartyMove = { type: "start", order: toss(room), seed: randomInt(2 ** 32) };
      return [start, ...opening(after(room, [start], at))];
    }
    case "lobby":
      if (hostOf(room)?.id !== seat) throw new PartyRuleError("Only the host can start another match.");
      return [{ type: "lobby" }];
    case "stop":
      if (hostOf(room)?.id !== seat) throw new PartyRuleError("Only the host can end the match.");
      return [{ type: "stop", seat }];
    case "settings":
      if (hostOf(room)?.id !== seat) throw new PartyRuleError("Only the host can change the game.");
      if (!availableFormats().includes(action.settings.format)) throw new PartyRuleError("That format isn't available.");
      // From a finished match, this is also the way back to the lobby.
      if (room.match) return [{ type: "lobby" }, { type: "settings", settings: action.settings }];
      return sameSettings(room.settings, action.settings) ? [] : [{ type: "settings", settings: action.settings }];
    case "timeout": {
      const up = timeUpAt(room);
      return action.turn === turnKey(room) && up !== null && now >= up ? playFor(room, at) : [];
    }
  }

  // Someone who acts is clearly back, even if they never tapped the button.
  const back: PartyMove[] = me.away ? [{ type: "back", seat }] : [];

  // Two people reaching for it at once want the same thing.
  if (action.type === "pause") return room.paused ? [] : [...back, { type: "pause", seat }];
  if (action.type === "resume") return room.paused ? [...back, { type: "resume", seat }] : [];

  if (action.type === "move") return [...back, { type: "move", seat, playerId: action.playerId, to: action.to, keep: true }];

  if (action.type === "ready") {
    if (action.turn !== turnKey(room)) throw new PartyRuleError("The final XIs are in.");
    return [...back, ...settle(after(room, back, at), [{ type: "ready", seat }], at)];
  }

  // Games where everyone plays at once.
  if (action.type === "buzz" || action.type === "guess" || action.type === "bid" || action.type === "drop") {
    if (action.turn !== actionKey(room, action.type)) throw new PartyRuleError(room.match?.game === "auction" ? "The hammer has fallen." : "That round has moved on.");
    const here = after(room, back, at);
    if (action.type === "buzz") return [...back, { type: "buzz", seat }];
    if (action.type === "bid") return [...back, ...inAuction(here, [{ type: "bid", seat, amount: action.amount }], at)];
    if (action.type === "drop") return [...back, ...inAuction(here, [{ type: "drop", seat }], at)];
    const s = here.match && isQuiz(here.match) ? here.match.session : null;
    if (!s || whoRound(s)?.buzz !== here.order.indexOf(seat)) throw new PartyRuleError("Buzz first.");
    const { name } = personIn(getCardSet(here.settings.format), action.playerId);
    const { answer, accepts } = mysteryOf(here);
    return [...back, ...(accepts.includes(action.playerId) ? [{ type: "guess" as const, name, answer }] : missed(here, name, at))];
  }

  if (action.type === "play") {
    if (action.turn !== turnKey(room)) throw new PartyRuleError("That round has moved on.");
    return [...back, { type: "play", seat, cardId: action.cardId, stat: action.stat }];
  }

  if (seatOnClock(room)?.id !== seat) throw new PartyRuleError("It's not your turn.");
  if (action.turn !== turnKey(room)) throw new PartyRuleError("That turn has moved on.");

  switch (action.type) {
    case "call":
      return [...back, { type: "call", stat: action.stat }];
    case "answer":
      return [...back, { type: "answer", cell: action.cell, playerId: action.playerId }];
    case "next":
    case "pass":
      return [...back, { type: action.type }];
  }

  if (room.match?.game !== "draft") throw new PartyRuleError("That move belongs to another game.");
  const duel = room.match.session;
  if (action.type === "roll" || action.type === "reroll") return [...back, draw(room, duel, action.type, at)];
  const roll = partyRoll(room);
  if (!roll) throw new PartyRuleError("Roll first.");
  if (action.type === "pick") {
    const player = poolFor(room, roll).find((p) => p.key === action.playerKey);
    if (!player) throw new PartyRuleError("That player isn't in this roll.");
    return [...back, { type: "pick", player, positionId: action.positionId }];
  }
  const check = duelCanSkip(duel, duelEvaluate(duel, poolFor(room, roll)));
  if (!check.ok) throw new PartyRuleError(check.reason);
  return [...back, { type: "skip" }];
}

/** Entries are stored as JSON text, because the database drops nulls and empty lists. */
const entryKey = (index: number) => `e${String(index).padStart(5, "0")}`;
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const firebaseLog: PartyLog = {
  async read(code) {
    const log = await dbGet<Record<string, string>>(`rooms/${code}/log`);
    return log && Object.keys(log).sort().map((k) => JSON.parse(log[k]) as PartyEntry);
  },
  async append(code, index, entry) {
    // Noted first, so that a room can never exist without a date to delete it by.
    if (index === 0) await dbUpdate({ [`expiry/${day(Date.now())}/${code}`]: true });
    return dbCreate(`rooms/${code}/log/${entryKey(index)}`, JSON.stringify(entry));
  },
  react: (code, seat, reaction) => dbUpdate({ [`rooms/${code}/reactions/${seat}`]: reaction }),
  // Its date stays in the list, so the daily clean-up catches anything written at the same moment.
  remove: (code) => dbUpdate({ [`rooms/${code}`]: null }),
  record: (results) =>
    dbUpdate(Object.fromEntries(Object.entries(results).map(([uid, entry]) => [`users/${uid}/history/${entry.id}`, JSON.stringify(entry)]))),
};

/** Deletes rooms opened `PARTY.keepDays` or more calendar days ago. */
export async function deleteOldRooms(): Promise<void> {
  const last = day(Date.now() - PARTY.keepDays * 86_400_000);
  const days = await dbGet<Record<string, Record<string, true>>>("expiry", { orderBy: '"$key"', endAt: `"${last}"` });
  const old = Object.entries(days ?? {}).flatMap(([d, codes]) => [`expiry/${d}`, ...Object.keys(codes).map((c) => `rooms/${c}`)]);
  if (old.length > 0) await dbUpdate(Object.fromEntries(old.map((path) => [path, null])));
}

const server = createPartyServer(firebaseLog);

/** Null when Firebase is not set up. */
export const partyServer = () => (firebaseConfigured() ? server : null);
