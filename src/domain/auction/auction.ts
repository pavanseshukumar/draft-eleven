/**
 * Auction Room. Players come up one at a time and everyone bids at once from a purse of their own.
 * The highest bid when the clock runs out wins. Winners go into an XI under the normal team rules,
 * and are moved between places when that makes room. When every XI is full, the best team rating wins.
 */
import { FORMATS, type Format } from "../config/formats";
import { AUCTION, POSITIONS } from "../config/game-config";
import type { DraftSession } from "../draft/draft";
import type { DuelSession } from "../duel/duel";
import { eligiblePositionIds } from "../eligibility/eligibility";
import { cleanNames } from "../names";
import type { SeasonPlayer } from "../types";

export interface AuctionPick {
  player: SeasonPlayer;
  price: number;
}

export interface AuctionSide {
  name: string;
  purse: number;
  picks: AuctionPick[];
}

export interface Lot {
  player: SeasonPlayer;
  /** The last sale stays on screen until then. */
  opensAt: string;
  closesAt: string;
  bid: { side: number; amount: number } | null;
  /** How many bids there have been. */
  bids: number;
  /** Sides that have passed on this player. */
  out: number[];
}

/** A lot that has gone. `side` is null when nobody bought. */
export interface Sale {
  player: SeasonPlayer;
  side: number | null;
  price: number;
  /** Nobody bid, and the player was handed to whoever had the most gaps. */
  given: boolean;
}

export interface AuctionSession {
  id: string;
  format: Format;
  createdAt: string;
  updatedAt: string;
  status: "in-progress" | "finished";
  hideRatings: boolean;
  sides: AuctionSide[];
  lot: Lot | null;
  sales: Sale[];
}

export class AuctionRuleError extends Error {}

const plus = (at: string, seconds: number) => new Date(Date.parse(at) + seconds * 1000).toISOString();

export function createAuction(id: string, names: string[], now: string, { format, hideRatings }: { format: Format; hideRatings: boolean }): AuctionSession {
  if (names.length < AUCTION.minPlayers || names.length > AUCTION.maxPlayers)
    throw new AuctionRuleError(`An auction needs ${AUCTION.minPlayers} to ${AUCTION.maxPlayers} players.`);
  return {
    id,
    format,
    createdAt: now,
    updatedAt: now,
    status: "in-progress",
    hideRatings,
    sides: cleanNames(names).map((name) => ({ name, purse: AUCTION.purse, picks: [] })),
    lot: null,
    sales: [],
  };
}

const placesOf = new WeakMap<SeasonPlayer, string[]>();
function places(sp: SeasonPlayer): string[] {
  let ids = placesOf.get(sp);
  if (!ids) placesOf.set(sp, (ids = eligiblePositionIds(sp)));
  return ids;
}

/** A place for every player, in the order given, or null when they don't all fit in one XI. */
export function arrange(players: SeasonPlayer[]): string[] | null {
  const holder = new Map<string, number>();
  const seat = (i: number, tried: Set<string>): boolean =>
    places(players[i]).some((id) => {
      if (tried.has(id)) return false;
      tried.add(id);
      const other = holder.get(id);
      if (other !== undefined && !seat(other, tried)) return false;
      holder.set(id, i);
      return true;
    });
  if (!players.every((_, i) => seat(i, new Set()))) return null;
  const out: string[] = [];
  for (const [id, i] of holder) out[i] = id;
  return out;
}

export const isFull = (side: AuctionSide) => side.picks.length >= POSITIONS.length;

/** Why this player can't join the XI, or null when they can. */
export function cannotTake(side: AuctionSide, sp: SeasonPlayer, format: Format): string | null {
  const own = side.picks.map((p) => p.player);
  const { maxOverseas, maxPerTeam } = FORMATS[format];
  if (isFull(side)) return "Your XI is full.";
  if (own.some((p) => p.player.id === sp.player.id)) return "Already in your XI.";
  if (maxOverseas !== null && sp.player.overseas === "overseas" && own.filter((p) => p.player.overseas === "overseas").length >= maxOverseas)
    return `You have ${maxOverseas} overseas players already.`;
  if (maxPerTeam !== null && own.filter((p) => p.season.franchiseId === sp.season.franchiseId).length >= maxPerTeam)
    return `You have ${maxPerTeam} players from ${sp.season.teamName} already.`;
  return arrange([...own, sp]) ? null : "No open place in your XI for this player.";
}

/** The most a side can bid and still afford the base price for every place left after this one. */
export const maxBid = (side: AuctionSide) => side.purse - (POSITIONS.length - side.picks.length - 1) * AUCTION.basePrice;

export const nextBid = (lot: Lot) => (lot.bid ? lot.bid.amount + 1 : AUCTION.basePrice);

/** Whether a side could still make a higher bid on this lot. */
export function canBid(s: AuctionSession, side: number): boolean {
  const { lot } = s;
  return lot !== null && lot.bid?.side !== side && !lot.out.includes(side) && maxBid(s.sides[side]) >= nextBid(lot) && cannotTake(s.sides[side], lot.player, s.format) === null;
}

const requireLot = (s: AuctionSession): Lot => {
  if (s.status !== "in-progress") throw new AuctionRuleError("This match is over.");
  if (!s.lot) throw new AuctionRuleError("There is nobody up for sale.");
  return s.lot;
};

export function openLot(s: AuctionSession, player: SeasonPlayer, seconds: number, now: string): AuctionSession {
  if (s.status !== "in-progress") throw new AuctionRuleError("This match is over.");
  if (s.lot) throw new AuctionRuleError("Someone is already up for sale.");
  const opensAt = plus(now, AUCTION.soldSeconds);
  return { ...s, lot: { player, opensAt, closesAt: plus(opensAt, seconds), bid: null, bids: 0, out: [] }, updatedAt: now };
}

export function placeBid(s: AuctionSession, side: number, amount: number, now: string): AuctionSession {
  const lot = requireLot(s);
  if (lot.bid?.side === side) throw new AuctionRuleError("You already have the highest bid.");
  const problem = cannotTake(s.sides[side], lot.player, s.format);
  if (problem) throw new AuctionRuleError(problem);
  if (!Number.isInteger(amount) || amount < nextBid(lot))
    throw new AuctionRuleError(lot.bid ? `${s.sides[lot.bid.side].name} got to ${lot.bid.amount} first.` : `Bids start at ${AUCTION.basePrice}.`);
  if (amount > maxBid(s.sides[side])) throw new AuctionRuleError(`The most you can bid is ${maxBid(s.sides[side])}. You need the rest to fill your XI.`);
  const answer = plus(now, AUCTION.answerSeconds);
  return {
    ...s,
    lot: { ...lot, bid: { side, amount }, bids: lot.bids + 1, out: lot.out.filter((x) => x !== side), closesAt: answer > lot.closesAt ? answer : lot.closesAt },
    updatedAt: now,
  };
}

export function dropOut(s: AuctionSession, side: number, now: string): AuctionSession {
  const lot = requireLot(s);
  if (lot.bid?.side === side) throw new AuctionRuleError("You have the highest bid.");
  return lot.out.includes(side) ? s : { ...s, lot: { ...lot, out: [...lot.out, side] }, updatedAt: now };
}

export const unsold = (s: AuctionSession) => s.sales.filter((x) => x.side === null).length;
/** After this many unsold players, one nobody bids for is handed out, so an auction always ends. */
export const unsoldAllowed = (s: AuctionSession) => AUCTION.unsoldPerPlayer * s.sides.length;

/** Ends the lot. `give` hands a player nobody bid for to whoever has the most gaps, whatever has gone unsold. */
export function hammer(s: AuctionSession, now: string, give = false): AuctionSession {
  const lot = requireLot(s);
  let to = lot.bid?.side ?? null;
  const given = to === null && (give || unsold(s) >= unsoldAllowed(s));
  if (given)
    to =
      s.sides
        .map((_, i) => i)
        .filter((i) => cannotTake(s.sides[i], lot.player, s.format) === null)
        .sort((a, b) => s.sides[a].picks.length - s.sides[b].picks.length || s.sides[b].purse - s.sides[a].purse || a - b)[0] ?? null;
  const price = to === null ? 0 : (lot.bid?.amount ?? AUCTION.basePrice);
  const sides = s.sides.map((x, i) => (i === to ? { ...x, purse: x.purse - price, picks: [...x.picks, { player: lot.player, price }] } : x));
  return {
    ...s,
    sides,
    lot: null,
    sales: [...s.sales, { player: lot.player, side: to, price, given: given && to !== null }],
    status: sides.every(isFull) ? "finished" : "in-progress",
    updatedAt: now,
  };
}

/** Ends an auction that has run out of players anyone can use. */
export const closeAuction = (s: AuctionSession, now: string): AuctionSession => ({ ...s, lot: null, status: "finished", updatedAt: now });

const drafts = new WeakMap<AuctionSide, DraftSession>();
/** A side's XI in the shape the draft screens and the rating rules use. */
export function auctionDraft(s: AuctionSession, side: number): DraftSession {
  const own = s.sides[side];
  const status = isFull(own) ? "complete" : s.status === "finished" ? "exhausted" : "in-progress";
  const known = drafts.get(own);
  if (known?.status === status) return known;
  const players = own.picks.map((p) => p.player);
  const at = arrange(players)!;
  const draft: DraftSession = {
    id: `${s.id}:${side}`,
    format: s.format,
    seed: 0,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    status,
    rolls: [],
    selections: players.map((player, i) => ({ positionId: at[i], rollIndex: i, selectedAt: s.createdAt, player })),
  };
  drafts.set(own, draft);
  return draft;
}

/** The auction as a draft that has no turns, to be scored and shown by the same rules. */
export const asDuel = (s: AuctionSession): DuelSession => ({
  id: s.id,
  format: s.format,
  seed: 0,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
  status: s.status,
  sides: s.sides.map(({ name }, i) => ({ name, draft: auctionDraft(s, i) })),
  hideRatings: s.hideRatings,
  slot: 0,
  turns: [],
});
