/** What the versus games have in common: whose turn it is, when it ends and how it went. */
import { FORMAT_IDS, FORMATS, type Format } from "../config/formats";
import { asDuel, type AuctionSession } from "../auction/auction";
import { nextClash, roundShown, type ClashSession } from "../clash/clash";
import { AUCTION, CLASH, PARTY, POSITIONS, TRUMPS, VERSUS, WHOAMI } from "../config/game-config";
import { activeSide, duelResult, type DuelSession } from "../duel/duel";
import { noughtsOutcome, sideToPlay, squaresHeld, type NoughtsSession } from "../noughts/noughts";
import { displayRating, scaleRating } from "../rating/display";
import { rateSeasonPlayer } from "../rating/rating";
import { currentRound, nextStep, trumpScores, trumpWinners, type CardMatch, type TrumpSession } from "../trumps/trumps";
import { displayName, recordLabel } from "../types";
import { whoScores, type WhoSession } from "../whoami/whoami";

export type GameId = "draft" | "auction" | "whoami" | "trumps" | "noughts" | "clash" | "jersey" | "ring";

/** `colors` holds the colour each side chose. Without it, sides take the colours in order. */
export type Match = { colors?: number[] } & (
  | { game: "draft"; session: DuelSession }
  | { game: "auction"; session: AuctionSession }
  | { game: "whoami" | "jersey"; session: WhoSession }
  | { game: "trumps"; session: TrumpSession }
  | { game: "noughts"; session: NoughtsSession }
  | { game: "clash" | "ring"; session: ClashSession }
);

/** Clues, a buzzer and a name: Who Am I? and Jersey Number. */
export const isQuiz = (m: Match): m is Extract<Match, { session: WhoSession; game: "whoami" | "jersey" }> => m.game === "whoami" || m.game === "jersey";
/** A hand of cards to choose from: Card Clash and Ring Clash. */
export const isClash = (m: Match): m is Extract<Match, { session: ClashSession; game: "clash" | "ring" }> => m.game === "clash" || m.game === "ring";

export interface GameInfo {
  id: GameId;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  /** A few words for its tile on the home page. */
  short: string;
  /** One line that says how it is won. */
  pitch: string;
  /** Everyone plays at once, so it needs a phone each. */
  partyOnly: boolean;
  /** The records it can be played with. None for a game that isn't about cricket. */
  formats: readonly Format[];
  /** What the clock in a party measures, and the times to choose from. */
  time: { label: string; per: string; options: readonly number[]; default: number };
}

const TURN = { label: "Time for each turn", per: "a turn", options: PARTY.turnSeconds, default: PARTY.defaultTurnSeconds };

export const GAMES: Record<GameId, GameInfo> = {
  draft: {
    id: "draft",
    name: "Draft XI",
    minPlayers: VERSUS.minTeams,
    maxPlayers: VERSUS.maxTeams,
    short: "Roll a team, pick a player and build the best XI.",
    pitch: "Roll a team, pick a player who was in it, and build the strongest XI.",
    partyOnly: false,
    formats: FORMAT_IDS,
    time: TURN,
  },
  auction: {
    id: "auction",
    name: "Auction Room",
    minPlayers: AUCTION.minPlayers,
    maxPlayers: AUCTION.maxPlayers,
    short: "Outbid your friends for every player.",
    pitch: "Bid against each other for every player. Buy a squad of 15, then pick the strongest XI from it.",
    partyOnly: true,
    formats: FORMAT_IDS,
    time: { label: "Time to open the bidding", per: "a player", options: AUCTION.lotSeconds, default: AUCTION.defaultLotSeconds },
  },
  whoami: {
    id: "whoami",
    name: "Who Am I?",
    minPlayers: WHOAMI.minPlayers,
    maxPlayers: WHOAMI.maxPlayers,
    short: "Buzz first and name the player.",
    pitch: "Clues appear one by one. Buzz first and name the player.",
    partyOnly: true,
    formats: FORMAT_IDS,
    time: { label: "Time for each clue", per: "a clue", options: WHOAMI.clueSeconds, default: WHOAMI.defaultClueSeconds },
  },
  trumps: {
    id: "trumps",
    name: "Trump Cards",
    minPlayers: TRUMPS.minPlayers,
    maxPlayers: TRUMPS.maxPlayers,
    short: "Beat the others with your best number.",
    pitch: "Call your card's best number. The top number wins the point.",
    partyOnly: false,
    formats: FORMAT_IDS,
    time: TURN,
  },
  noughts: {
    id: "noughts",
    name: "Noughts & Crosses",
    minPlayers: 2,
    maxPlayers: 2,
    short: "Name players to get three in a row.",
    pitch: "Name a player who fits the row and the column. Three in a row wins.",
    partyOnly: false,
    formats: FORMAT_IDS,
    time: TURN,
  },
  clash: {
    id: "clash",
    name: "Card Clash",
    minPlayers: CLASH.minPlayers,
    maxPlayers: CLASH.maxPlayers,
    short: "Pick which card to play from your hand.",
    pitch: "Hold a hand of players and choose which to play each round. Win the most rounds.",
    partyOnly: false,
    formats: FORMAT_IDS,
    time: { label: "Time for each round", per: "a round", options: CLASH.roundSeconds, default: CLASH.defaultRoundSeconds },
  },
  jersey: {
    id: "jersey",
    name: "Jersey Number",
    minPlayers: WHOAMI.minPlayers,
    maxPlayers: WHOAMI.maxPlayers,
    short: "See a shirt. Buzz and say who wore it.",
    pitch: "A country and a shirt number. Buzz first and name who wore it.",
    partyOnly: true,
    formats: ["odi", "t20"],
    time: { label: "Time for each clue", per: "a clue", options: WHOAMI.clueSeconds, default: WHOAMI.defaultClueSeconds },
  },
  ring: {
    id: "ring",
    name: "Ring Clash",
    minPlayers: CLASH.minPlayers,
    maxPlayers: CLASH.maxPlayers,
    short: "Card Clash with wrestling legends.",
    pitch: "Hold a hand of wrestlers and choose who to send in each round. Win the most rounds.",
    partyOnly: false,
    formats: [],
    time: { label: "Time for each round", per: "a round", options: CLASH.roundSeconds, default: CLASH.defaultRoundSeconds },
  },
};

export const GAME_IDS = Object.keys(GAMES) as GameId[];
export const isGame = (x: unknown): x is GameId => typeof x === "string" && Object.hasOwn(GAMES, x);

/** The format asked for, or the first the game can be played in. */
export const formatFor = (game: GameId, format: Format): Format => {
  const { formats } = GAMES[game];
  return formats.length === 0 || formats.includes(format) ? format : formats[0];
};

/** "Card Clash, IPL". Only the name where formats mean nothing. */
export const gameLabel = (game: GameId, format: Format | undefined) => (format && GAMES[game].formats.length > 0 ? `${GAMES[game].name}, ${FORMATS[format].label}` : GAMES[game].name);

export const playersLabel = ({ minPlayers: a, maxPlayers: b }: GameInfo) => (a === b ? `${a} players` : `${a} to ${b} players`);

/** Someone goes first, so a toss decides who. Not where everyone plays at once from the start. */
export const hasToss = (game: GameId) => !GAMES[game].partyOnly;

export const sideNames = (m: Match): string[] => (m.game === "draft" || m.game === "auction" ? m.session.sides.map((s) => s.name) : m.session.names);

/** True while the cards of a round lie face up and the next round has yet to be dealt. */
export const cardsShown = (m: Match) =>
  m.session.status === "in-progress" && ((m.game === "trumps" && currentRound(m.session).stat !== null) || (isClash(m) && roundShown(m.session)));

/** The side that must act next. Null when the match is over, and while everyone plays at once, as when cards are chosen in Card Clash. Whoever calls next deals the next round. */
export function sideOnClock(m: Match): number | null {
  if (m.session.status !== "in-progress" || m.game === "auction" || isQuiz(m)) return null;
  if (m.game === "draft") return activeSide(m.session);
  if (m.game === "noughts") return sideToPlay(m.session);
  if (!cardsShown(m)) return isClash(m) ? null : currentRound(m.session).caller;
  const next = isClash(m) ? nextClash(m.session) : nextStep(m.session);
  return next.kind === "round" ? next.caller : currentRound(m.session).caller;
}

export interface PlayerResult {
  side: number;
  name: string;
  /** 1 is the winner; level players share a rank. Null when an XI was never completed. */
  rank: number | null;
  score: string;
}

export interface MatchSummary {
  headline: string;
  detail: string;
  /** Null for a draw or no result. */
  winner: number | null;
  /** Best first. */
  players: PlayerResult[];
}

/** "Ann, Ben and Cat" */
export const list = (names: string[]) => (names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The average player rating on the display scale. Averaging first keeps the order of the totals that break a tie. */
export const tieBreakScore = (ratingSum: number) => scaleRating(ratingSum / POSITIONS.length).toFixed(2);

function draftSummary(s: DuelSession, noResult: string): MatchSummary {
  const { scores, standings, outcome } = duelResult(s);
  const name = (side: number) => s.sides[side].name;
  const rating = (side: number) => displayRating(scores[side].strength.overall);
  const players = standings.map(({ side, rank }) => ({
    side,
    rank,
    name: name(side),
    score: rank === null ? `${s.sides[side].draft.selections.length}/${POSITIONS.length}` : String(rating(side)),
  }));
  if (outcome.kind === "no-result")
    return { headline: "No result", detail: noResult, winner: null, players };
  if (outcome.kind === "draw")
    return { headline: "It's a draw", detail: `${list(outcome.sides.map(name))} finished level on every measure.`, winner: null, players };
  const { winner, by } = outcome;
  const next = standings[1].side;
  const detail =
    by === "forfeit"
      ? "Nobody else completed an XI."
      : by === "tiebreak"
        ? `Level with ${name(next)} at ${rating(winner)}, so the average player rating decided it: ${tieBreakScore(scores[winner].ratingSum)} to ${tieBreakScore(scores[next].ratingSum)}.`
        : `Team rating ${rating(winner)}, against ${rating(next)} for ${name(next)}.`;
  return { headline: `${name(winner)} wins`, detail, winner, players };
}

const ranked = (names: string[], scores: number[]): PlayerResult[] =>
  names
    .map((name, side) => ({ side, name, rank: 1 + scores.filter((x) => x > scores[side]).length, score: String(scores[side]) }))
    .sort((a, b) => a.rank - b.rank);

function trumpsSummary(s: CardMatch, ring = false): MatchSummary {
  const scores = trumpScores(s);
  const winners = trumpWinners(s);
  const players = ranked(s.names, scores);
  if (winners.length > 1)
    return { headline: "It's a draw", detail: `${list(winners.map((w) => s.names[w]))} finished level on ${scores[winners[0]]}.`, winner: null, players };
  const over = currentRound(s).stage > 0 ? ` after ${ring ? "sudden death" : "a Super Over"}` : "";
  return {
    headline: `${s.names[winners[0]]} wins`,
    detail: `${players[0].score} to ${players[1].score}${over}, in ${s.rounds.length} rounds.`,
    winner: winners[0],
    players,
  };
}

function noughtsSummary(s: NoughtsSession): MatchSummary {
  const outcome = noughtsOutcome(s);
  const held = [squaresHeld(s, 0), squaresHeld(s, 1)];
  const players = ranked(s.names, held);
  if (outcome.kind === "draw")
    return { headline: "It's a draw", detail: `No three in a row, and ${held[0]} ${held[0] === 1 ? "square" : "squares"} each.`, winner: null, players };
  const { winner, by } = outcome;
  // A line beats holding more squares.
  const standing = [winner, 1 - winner].map((side, i) => ({ side, name: s.names[side], rank: i + 1, score: String(held[side]) }));
  return {
    headline: `${s.names[winner]} wins`,
    detail: by === "line" ? "Three in a row." : `No three in a row, so squares decided it: ${held[winner]} to ${held[1 - winner]}.`,
    winner,
    players: standing,
  };
}

function whoSummary(s: WhoSession): MatchSummary {
  const scores = whoScores(s);
  const players = ranked(s.names, scores);
  const top = players.filter((p) => p.rank === 1);
  const got = s.rounds.filter((r) => r.winner !== null).length;
  if (top.length > 1)
    return { headline: "It's a draw", detail: `${list(top.map((p) => p.name))} finished level on ${top[0].score}.`, winner: null, players };
  return { headline: `${top[0].name} wins`, detail: `${top[0].score} points to ${players[1].score}. ${got} of ${s.rounds.length} players named.`, winner: top[0].side, players };
}

/** How a finished match went. */
export function summarize(m: Match): MatchSummary {
  if (m.game === "draft") return draftSummary(m.session, "Nobody completed an XI before running out of rolls.");
  if (m.game === "auction") return draftSummary(asDuel(m.session), "Nobody bought enough players for a full XI.");
  if (isQuiz(m)) return whoSummary(m.session);
  return m.game === "noughts" ? noughtsSummary(m.session) : trumpsSummary(m.session, m.game === "ring");
}

export type MatchMode = "party" | "pass";

export interface HistoryXI {
  name: string;
  picks: { position: string; player: string; from: string; rating: number }[];
}

/** One finished match, as kept in a player's history. */
export interface HistoryEntry {
  id: string;
  game: GameId;
  mode: MatchMode;
  format: Format;
  at: string;
  headline: string;
  detail: string;
  /** Best first. */
  players: { name: string; rank: number | null; score: string }[];
  /** Which of `players` the account holder was. Null on a shared device, where nobody in particular was. */
  me: number | null;
  /** Draft XI and Auction Room only, in the order of `players`. */
  xis?: HistoryXI[];
}

export function historyEntry(m: Match, mode: MatchMode, mySide: number | null): HistoryEntry {
  const { headline, detail, players } = summarize(m);
  const { id, updatedAt } = m.session;
  return {
    id: `${Date.parse(updatedAt)}-${id.replace(/[^A-Za-z0-9-]/g, "-")}`,
    game: m.game,
    mode,
    format: m.session.format ?? "ipl",
    at: updatedAt,
    headline,
    detail,
    players: players.map(({ name, rank, score }) => ({ name, rank, score })),
    me: mySide === null ? null : players.findIndex((p) => p.side === mySide),
    ...(m.game === "draft" || m.game === "auction" ? { xis: players.map((p) => xi(m.game === "draft" ? m.session : asDuel(m.session), p.side)) } : {}),
  };
}

function xi(s: DuelSession, side: number): HistoryXI {
  const { name, draft } = s.sides[side];
  const picks = POSITIONS.toSorted((a, b) => a.battingOrder - b.battingOrder).flatMap((pos) => {
    const sel = draft.selections.find((x) => x.positionId === pos.id);
    if (!sel) return [];
    return [{
      position: pos.short,
      player: displayName(sel.player.player),
      from: recordLabel(sel.player.season),
      rating: displayRating(rateSeasonPlayer(sel.player).overall),
    }];
  });
  return { name, picks };
}

/** Wins and matches played in party mode, where it is known which player was you. */
export function record(entries: HistoryEntry[]) {
  const mine = entries.filter((e) => e.me !== null && e.me >= 0);
  const outright = (e: HistoryEntry) => e.players[e.me!].rank === 1 && e.players.filter((p) => p.rank === 1).length === 1;
  return { played: mine.length, won: mine.filter(outright).length };
}
