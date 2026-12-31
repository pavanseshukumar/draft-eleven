/**
 * Auction Room. Players come up one at a time and everyone bids at once from a purse of their own.
 * The highest bid when the clock runs out wins. Each side
 * buys a squad, which goes into an XI and a bench by itself. A player nobody bids for goes unsold: nobody
 * is ever given one. After the last sale everyone picks their final XI, under the normal team rules, and
 * the best team rating wins.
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
  /** Their place in the XI. Null on the bench. */
  positionId: string | null;
}

export interface AuctionSide {
  name: string;
  purse: number;
  picks: AuctionPick[];
  /** They have moved someone themselves. From then on nobody in the squad is moved for them. */
  arranged?: boolean;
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
}

export interface AuctionSession {
  id: string;
  format: Format;
  createdAt: string;
  updatedAt: string;
  status: "in-progress" | "finished";
  sides: AuctionSide[];
  lot: Lot | null;
  sales: Sale[];
  /** Once the buying is over: until when XIs can be changed, and the sides that are happy with theirs. */
  choosing: { endsAt: string; ready: number[] } | null;
}

export class AuctionRuleError extends Error {}

const plus = (at: string, seconds: number) => new Date(Date.parse(at) + seconds * 1000).toISOString();

export function createAuction(id: string, names: string[], now: string, { format }: { format: Format }): AuctionSession {
  if (names.length < AUCTION.minPlayers || names.length > AUCTION.maxPlayers)
    throw new AuctionRuleError(`An auction needs ${AUCTION.minPlayers} to ${AUCTION.maxPlayers} players.`);
  return {
    id,
    format,
    createdAt: now,
    updatedAt: now,
    status: "in-progress",
    sides: cleanNames(names).map((name) => ({ name, purse: AUCTION.purse, picks: [] })),
    lot: null,
    sales: [],
    choosing: null,
  };
}

const placesOf = new WeakMap<SeasonPlayer, string[]>();
function places(sp: SeasonPlayer): string[] {
  let ids = placesOf.get(sp);
  if (!ids) placesOf.set(sp, (ids = eligiblePositionIds(sp)));
  return ids;
}

/** Players the XI rules count together, and how many of them one XI can have. */
function limitOn(sp: SeasonPlayer, format: Format): { group: string; most: number } | null {
  const { maxOverseas, maxPerTeam } = FORMATS[format];
  if (maxOverseas !== null && sp.player.overseas === "overseas") return { group: "overseas", most: maxOverseas };
  return maxPerTeam === null ? null : { group: sp.season.franchiseId, most: maxPerTeam };
}

/**
 * Puts as many of a squad as possible into the XI, within its limits. It builds on the XI there is:
 * each player who comes in takes an open place if there is one, and otherwise makes others move up.
 */
function fillXi(picks: AuctionPick[], format: Format): AuctionPick[] {
  const holder = new Map(picks.flatMap((p, i) => (p.positionId === null ? [] : [[p.positionId, i] as const])));
  const limits = picks.map((p) => limitOn(p.player, format));
  const seated = (i: number) => [...holder.values()].includes(i);
  const hasRoom = (i: number) => {
    const limit = limits[i];
    return !limit || [...holder.values()].filter((j) => limits[j]?.group === limit.group).length < limit.most;
  };
  const seat = (i: number, tried: Set<string>): boolean => {
    const ids = places(picks[i].player);
    const id = ids.find((x) => !holder.has(x)) ?? ids.find((x) => !tried.has(x) && tried.add(x) && replace(holder.get(x)!, tried));
    if (id === undefined) return false;
    holder.set(id, i);
    return true;
  };
  /** Frees a player's place: they go to another, or to the bench for someone who counts towards the same limit. */
  const replace = (i: number, tried: Set<string>): boolean => {
    if (seat(i, tried)) return true;
    const group = limits[i]?.group;
    return group !== undefined && picks.some((_, j) => limits[j]?.group === group && !seated(j) && seat(j, tried));
  };
  while (picks.some((_, i) => !seated(i) && hasRoom(i) && seat(i, new Set())));
  const at = new Map([...holder].map(([id, i]) => [i, id]));
  return picks.map((p, i) => ({ ...p, positionId: at.get(i) ?? null }));
}

export const xiSize = (side: AuctionSide) => side.picks.filter((p) => p.positionId !== null).length;
export const benchOf = (side: AuctionSide) => side.picks.filter((p) => p.positionId === null).map((p) => p.player);

/** Whether a squad has a full XI in it. */
export const canComplete = (side: AuctionSide, format: Format) =>
  xiSize(side) === POSITIONS.length || fillXi(side.picks, format).filter((p) => p.positionId !== null).length === POSITIONS.length;

/** Where a player goes to sit out. */
export const BENCH = "bench";

/** The squad after a player goes to a place, or null when they can't. Whoever was there swaps with them. */
function rearrange(side: AuctionSide, playerId: string, to: string, format: Format): AuctionPick[] | null {
  const pick = side.picks.find((p) => p.player.player.id === playerId);
  const target = to === BENCH ? null : to;
  if (!pick || pick.positionId === target || (target !== null && !places(pick.player).includes(target))) return null;
  const other = target === null ? undefined : side.picks.find((p) => p.positionId === target);
  if (other && pick.positionId !== null && !places(other.player).includes(pick.positionId)) return null;
  const picks = side.picks.map((p) => (p === pick ? { ...p, positionId: target } : p === other ? { ...p, positionId: pick.positionId } : p));
  const limit = limitOn(pick.player, format);
  const together = picks.filter((p) => p.positionId !== null && limit && limitOn(p.player, format)?.group === limit.group).length;
  return limit && pick.positionId === null && together > limit.most ? null : picks;
}

export const canMove = (side: AuctionSide, playerId: string, to: string, format: Format) => rearrange(side, playerId, to, format) !== null;

/** The squad with a new player in it. One its owner has arranged stays as it is: the player gets an open place, or the bench. */
function withPick(side: AuctionSide, pick: AuctionPick, format: Format): AuctionPick[] {
  const picks = [...side.picks, pick];
  if (!side.arranged) return fillXi(picks, format);
  const open = places(pick.player).filter((id) => side.picks.every((p) => p.positionId !== id));
  for (const id of open) {
    const seated = rearrange({ ...side, picks }, pick.player.player.id, id, format);
    if (seated) return seated;
  }
  return picks;
}

export const isFull = (side: AuctionSide) => side.picks.length >= AUCTION.squadSize;

/** Why this player can't join the squad, or null when they can. A squad must always be able to end up with a full XI. */
export function cannotTake(side: AuctionSide, sp: SeasonPlayer, format: Format): string | null {
  if (isFull(side)) return "Your squad is full.";
  if (side.picks.some((p) => p.player.player.id === sp.player.id)) return "Already in your squad.";
  const needed = POSITIONS.length - (AUCTION.squadSize - side.picks.length - 1);
  if (xiSize(side) >= needed) return null;
  const xi = fillXi([...side.picks, { player: sp, price: 0, positionId: null }], format).filter((p) => p.positionId !== null).length;
  return xi >= needed ? null : "Your last places are for players who complete your XI.";
}

/** The most a side can bid and still afford the base price for every place left after this one. */
export const maxBid = (side: AuctionSide) => side.purse - (AUCTION.squadSize - side.picks.length - 1) * AUCTION.basePrice;

export const nextBid = (lot: Lot) => (lot.bid ? lot.bid.amount + AUCTION.bidStep : AUCTION.basePrice);

/** Whether an amount is one that can be bid at all. */
export const isBid = (amount: unknown): amount is number => typeof amount === "number" && Number.isInteger(amount / AUCTION.bidStep);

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
  if (s.choosing) throw new AuctionRuleError("The buying is over.");
  const opensAt = plus(now, AUCTION.soldSeconds);
  return { ...s, lot: { player, opensAt, closesAt: plus(opensAt, seconds), bid: null, bids: 0, out: [] }, updatedAt: now };
}

export function placeBid(s: AuctionSession, side: number, amount: number, now: string): AuctionSession {
  const lot = requireLot(s);
  if (lot.bid?.side === side) throw new AuctionRuleError("You already have the highest bid.");
  const problem = cannotTake(s.sides[side], lot.player, s.format);
  if (problem) throw new AuctionRuleError(problem);
  if (!isBid(amount)) throw new AuctionRuleError("Bids go up in steps of 25 lakh.");
  if (amount < nextBid(lot))
    throw new AuctionRuleError(lot.bid ? `${s.sides[lot.bid.side].name} got to ${lot.bid.amount} first.` : `Bids start at ${AUCTION.basePrice}.`);
  if (amount > maxBid(s.sides[side])) throw new AuctionRuleError(`The most you can bid is ${maxBid(s.sides[side])}. You need the rest to fill your squad.`);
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

/** Ends the lot. The highest bidder gets the player, and without a bid nobody does. */
export function hammer(s: AuctionSession, now: string): AuctionSession {
  const { player, bid } = requireLot(s);
  const sides = s.sides.map((x, i) =>
    i === bid?.side ? { ...x, purse: x.purse - bid.amount, picks: withPick(x, { player, price: bid.amount, positionId: null }, s.format) } : x,
  );
  const next: AuctionSession = { ...s, sides, lot: null, sales: [...s.sales, { player, side: bid?.side ?? null, price: bid?.amount ?? 0 }], updatedAt: now };
  return sides.every(isFull) ? closeAuction(next, now) : next;
}

/** Ends the buying, whether or not every squad is full. Without a full XI in any of them the match is over. */
export function closeAuction(s: AuctionSession, now: string): AuctionSession {
  if (s.status !== "in-progress" || s.choosing) throw new AuctionRuleError("The buying is over.");
  const next: AuctionSession = { ...s, lot: null, sides: s.sides.map((x) => (x.arranged ? x : { ...x, picks: fillXi(x.picks, s.format) })), updatedAt: now };
  return next.sides.some((x) => canComplete(x, s.format)) ? { ...next, choosing: { endsAt: plus(now, AUCTION.chooseSeconds), ready: [] } } : { ...next, status: "finished" };
}

/** Moves a player within a side's squad, at any time. A side that was ready has to say so again. With `keep`, later purchases leave the squad as it is. */
export function movePlayer(s: AuctionSession, side: number, playerId: string, to: string, now: string, keep: boolean): AuctionSession {
  if (s.status !== "in-progress") throw new AuctionRuleError("This match is over.");
  const picks = rearrange(s.sides[side], playerId, to, s.format);
  if (!picks) throw new AuctionRuleError("That player can't move there.");
  return {
    ...s,
    sides: s.sides.map((x, i) => (i === side ? { ...x, picks, ...(keep && { arranged: true }) } : x)),
    choosing: s.choosing && { ...s.choosing, ready: s.choosing.ready.filter((x) => x !== side) },
    updatedAt: now,
  };
}

const requireChoosing = (s: AuctionSession) => {
  if (s.status !== "in-progress" || !s.choosing) throw new AuctionRuleError("Final XIs aren't being picked now.");
  return s.choosing;
};

/** A side is happy with its XI. */
export function confirmXi(s: AuctionSession, side: number, now: string): AuctionSession {
  const choosing = requireChoosing(s);
  if (xiSize(s.sides[side]) < POSITIONS.length) throw new AuctionRuleError("Fill every place in your XI first.");
  return choosing.ready.includes(side) ? s : { ...s, choosing: { ...choosing, ready: [...choosing.ready, side] }, updatedAt: now };
}

/** Whether a side still has an XI to confirm. One without a full XI in its squad has nothing to decide. */
export const isChoosing = (s: AuctionSession, side: number) => !!s.choosing && !s.choosing.ready.includes(side) && canComplete(s.sides[side], s.format);

/** The XIs are final. Places left open are filled from the bench. */
export function finishAuction(s: AuctionSession, now: string): AuctionSession {
  requireChoosing(s);
  return { ...s, sides: s.sides.map((x) => ({ ...x, picks: fillXi(x.picks, s.format) })), choosing: null, status: "finished", updatedAt: now };
}

const drafts = new WeakMap<AuctionSide, DraftSession>();
/** A side's XI in the shape the draft screens and the rating rules use. */
export function auctionDraft(s: AuctionSession, side: number): DraftSession {
  const own = s.sides[side];
  const status = xiSize(own) === POSITIONS.length ? "complete" : s.status === "finished" ? "exhausted" : "in-progress";
  const known = drafts.get(own);
  if (known?.status === status) return known;
  const draft: DraftSession = {
    id: `${s.id}:${side}`,
    format: s.format,
    seed: 0,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    status,
    rolls: [],
    selections: own.picks.flatMap(({ player, positionId }, i) => (positionId === null ? [] : [{ positionId, rollIndex: i, selectedAt: s.createdAt, player }])),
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
  // Ratings stay secret until the final XIs are in.
  hideRatings: s.status !== "finished",
  slot: 0,
  turns: [],
});
