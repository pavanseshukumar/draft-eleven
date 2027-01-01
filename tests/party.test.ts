import { describe, expect, it } from "vitest";
import { asDuel, auctionDraft, benchOf, canBid, canMove, maxBid, nextBid, type AuctionSession, type AuctionSide } from "@/domain/auction/auction";
import { roundShown, type ClashSession } from "@/domain/clash/clash";
import { FORMATS } from "@/domain/config/formats";
import { AUCTION, CLASH, PARTY, POSITIONS, WHOAMI } from "@/domain/config/game-config";
import { rerollsRemaining } from "@/domain/draft/draft";
import { activeSide, duelEvaluate, duelResult } from "@/domain/duel/duel";
import {
  actionKey,
  applyMove,
  cardFormats,
  hostOf,
  isPlaying,
  parseAction,
  parseCode,
  parseSettings,
  partyCode,
  partyRoll,
  replay,
  seatOnClock,
  seatsWaiting,
  sideColors,
  timeUpAt,
  turnDeadline,
  turnKey,
  type PartyAction,
  type PartyEntry,
  type PartyMove,
  type PartyRoom,
  type PartySettings,
} from "@/domain/party/party";
import { isEmoji, type Reaction } from "@/domain/party/reactions";
import { eligiblePositionIds } from "@/domain/eligibility/eligibility";
import { validateTeam } from "@/domain/team/validation";
import { groupPlayers } from "@/domain/cards/cards";
import type { DuelSession } from "@/domain/duel/duel";
import { GAMES, summarize, type HistoryEntry } from "@/domain/match/match";
import { answersFor, canPlay, type NoughtsSession } from "@/domain/noughts/noughts";
import { callBlocked, currentRound, TRUMP_STATS, type TrumpSession } from "@/domain/trumps/trumps";
import { whoPhase, whoRound, whoScores, type WhoSession } from "@/domain/whoami/whoami";
import { getCardSet, getDataset, getMysteries } from "@/server/dataset";
import { seal, unseal } from "@/server/seal";
import { createPartyServer, RoomNotFoundError, type PartyLog } from "@/server/party";

const SETTINGS: PartySettings = { game: "draft", format: "ipl", hideRatings: false, turnSeconds: 60, callsEach: 3, rounds: 5, handSize: 7 };

/** A room log in memory that, like the database, stores text and lets only one writer win each number. */
function memoryLog() {
  const rooms = new Map<string, string[]>();
  const history: Record<string, HistoryEntry[]> = {};
  const reactions: ({ code: string; seat: string } & Reaction)[] = [];
  let clashes = 0;
  const log: PartyLog = {
    async read(code) {
      return rooms.get(code)?.map((e) => JSON.parse(e) as PartyEntry) ?? null;
    },
    async append(code, index, entry) {
      const entries = rooms.get(code) ?? [];
      if (entries.length !== index) {
        clashes++;
        return false;
      }
      rooms.set(code, [...entries, JSON.stringify(entry)]);
      return true;
    },
    async react(code, seat, reaction) {
      reactions.push({ code, seat, ...reaction });
    },
    async remove(code) {
      rooms.delete(code);
    },
    async record(results) {
      for (const [id, entry] of Object.entries(results)) (history[id] ??= []).push(entry);
    },
  };
  return { log, history, reactions, clashes: () => clashes };
}

async function setup(names: string[], settings = SETTINGS) {
  let now = Date.parse("2026-01-01T00:00:00Z");
  const { log, history, reactions, clashes } = memoryLog();
  const server = createPartyServer(log, () => now);
  const code = await server.open(settings, "u0", names[0]);
  const join = (id: string, name: string) => server.act(code, id, { type: "join", name });
  const ids = names.map((_, i) => `u${i}`);
  for (const [i, name] of names.slice(1).entries()) await join(ids[i + 1], name);
  const room = async () => replay(code, (await log.read(code))!, getCardSet);
  return {
    server,
    history,
    reactions,
    code,
    ids,
    join,
    room,
    clashes,
    now: () => now,
    wait: (seconds: number) => (now += seconds * 1000),
    act: (id: string, action: PartyAction) => server.act(code, id, action),
    /** Whoever is on the clock, and the turn they see. */
    async onClock() {
      const r = await room();
      return { id: seatOnClock(r)!.id, turn: turnKey(r)! };
    },
    /** The players the person on the clock could take. */
    async options() {
      const r = await room();
      const roll = partyRoll(r)!;
      return duelEvaluate(duelOf(r), getDataset(r.settings.format).playerPool(roll.franchiseId, roll.season)!);
    },
  };
}

const duelOf = (r: PartyRoom) => r.match!.session as DuelSession;

type Party = Awaited<ReturnType<typeof setup>>;

async function playTurn(p: Party) {
  const { id, turn } = await p.onClock();
  await p.act(id, { type: "roll", turn });
  const next = turnKey(await p.room())!;
  const pick = (await p.options()).find((e) => e.available);
  await p.act(id, pick ? { type: "pick", turn: next, playerKey: pick.sp.key, positionId: pick.openEligible[0].id } : { type: "skip", turn: next });
}

describe("party codes and requests", () => {
  it("makes codes that survive being typed back sloppily", () => {
    let n = 0;
    const code = partyCode((max) => (n += 7) % max);
    expect(code).toHaveLength(PARTY.codeLength);
    expect(parseCode(` ${code.slice(0, 2).toLowerCase()}-${code.slice(2).toLowerCase()} `)).toBe(code);
  });

  it("rejects malformed codes, settings and actions", () => {
    for (const bad of ["", "BCD", "BCDFGH", "AEIOU", "../..", "BC/DF"]) expect(parseCode(bad)).toBeNull();
    for (const bad of [null, {}, { ...SETTINGS, format: "toString" }, { ...SETTINGS, turnSeconds: 1 }, { ...SETTINGS, hideRatings: "yes" }, { ...SETTINGS, game: "chess" }, { ...SETTINGS, callsEach: 0 }, { ...SETTINGS, callsEach: 13 }, { ...SETTINGS, callsEach: 4.5 }, { ...SETTINGS, handSize: 6 }, { ...SETTINGS, handSize: 21 }, { ...SETTINGS, handSize: "7" }])
      expect(parseSettings(bad)).toBeNull();
    for (const bad of [null, {}, { type: "open" }, { type: "away", seat: "x" }, { type: "pick", turn: "1:0:1" }, { type: "roll" }, { type: "call", turn: "1", stat: "luck" }, { type: "answer", turn: "1", cell: 9, playerId: "x" }, { type: "play", turn: "1", stat: null }, { type: "play", turn: "1", cardId: "x", stat: "luck" }, { type: "play", turn: "1", cardId: "x" }])
      expect(parseAction(bad)).toBeNull();
    // Any length within the limits, and rooms from before Card Clash.
    expect(parseSettings({ ...SETTINGS, callsEach: 4, handSize: 13 })).toMatchObject({ callsEach: 4, handSize: 13 });
    expect(parseSettings({ ...SETTINGS, handSize: undefined })).toEqual(SETTINGS);
  });
});

describe("two copies of the server", () => {
  it("never acts on a room as it used to be", async () => {
    const { log } = memoryLog();
    let reads = 0;
    let now = Date.parse("2026-01-01T00:00:00Z");
    const counted: PartyLog = { ...log, read: (code) => (reads++, log.read(code)) };
    const [one, two] = [createPartyServer(counted, () => now), createPartyServer(counted, () => now)];
    const code = await one.open(SETTINGS, "u0", "Asha");
    await two.act(code, "u1", { type: "join", name: "Ben" });
    await one.act(code, "u0", { type: "start" });
    const room = async () => replay(code, (await log.read(code))!);
    const first = await room();
    const id = seatOnClock(first)!.id;
    // The second copy last saw the lobby, and the first copy has not seen this roll.
    await two.act(code, id, { type: "roll", turn: turnKey(first)! });
    await expect(one.act(code, id, { type: "roll", turn: turnKey(first)! })).rejects.toThrow(/moved on/);
    await one.act(code, id, { type: "reroll", turn: turnKey(await room())! });
    expect(rerollsRemaining(duelOf(await room()).sides[0].draft)).toBe(1);
    // A timer reported to the copy that is behind still ends the turn.
    now += (PARTY.handoverSeconds + PARTY.rollSeconds * 2 + 60) * 1000;
    await two.act(code, "u1", { type: "timeout", turn: turnKey(await room())! });
    expect(duelOf(await room()).turns).toHaveLength(1);
    // Asking the same copy twice costs no second look at the database.
    const again = await room();
    reads = 0;
    await two.act(code, seatOnClock(again)!.id, { type: "roll", turn: turnKey(again)! });
    expect(reads).toBe(0);
  });
});

describe("the clock at a handover", () => {
  it("waits for the turn to reach the next phone, and while a roll is shown", async () => {
    const p = await setup(["Asha", "Ben"]);
    const start = Date.parse("2026-01-01T00:00:00Z");
    const seconds = async () => (turnDeadline(await p.room())! - start) / 1000;
    await p.act("u0", { type: "start" });
    expect(await seconds()).toBe(PARTY.tossSeconds + 60);
    // Rolling at once: the waits overlap instead of adding up.
    p.wait(1);
    const { id, turn } = await p.onClock();
    await p.act(id, { type: "roll", turn });
    expect(await seconds()).toBe(64);
    expect(Date.parse((await p.room()).clockHeldUntil) - start).toBe(4_000);
    // Rolling again with the clock running stops it for the whole wait.
    p.wait(19);
    await p.act(id, { type: "reroll", turn: (await p.onClock()).turn });
    expect(await seconds()).toBe(67);
    // The next player gets a full turn, counted from when they can see it.
    p.wait(10);
    const pick = (await p.options()).find((e) => e.available)!;
    await p.act(id, { type: "pick", turn: (await p.onClock()).turn, playerKey: pick.sp.key, positionId: pick.openEligible[0].id });
    expect((await p.onClock()).id).not.toBe(id);
    expect(await seconds()).toBe(30 + PARTY.handoverSeconds + 60);
  });

  it("does not try to write on top of a room it knows is out of date", async () => {
    const { log, clashes } = memoryLog();
    const [one, two] = [createPartyServer(log), createPartyServer(log)];
    const code = await one.open(SETTINGS, "u0", "Asha");
    await two.act(code, "u1", { type: "join", name: "Ben" });
    await one.act(code, "u2", { type: "join", name: "Cy" }, 2);
    await two.act(code, "u3", { type: "join", name: "Di" }, 3);
    expect(clashes()).toBe(0);
    // Without the hint it still gets there, by way of a failed write.
    await one.act(code, "u4", { type: "join", name: "Ed" });
    expect(clashes()).toBe(1);
  });
});

describe("party lobby", () => {
  it("tells apart people with the same name, and refuses a seventh player", async () => {
    const p = await setup(["Asha", "asha", "  "]);
    for (const n of [3, 4, 5]) await p.join(`u${n}`, `P${n}`);
    await expect(p.join("u6", "Gus")).rejects.toThrow(/full/);
    expect((await p.room()).seats.map((s) => s.name)).toEqual(["Asha", "asha (2)", "Player", "P3", "P4", "P5"]);
  });

  it("gives one account one seat, however often it joins", async () => {
    const p = await setup(["Asha", "Ben"]);
    await p.join("u1", "Ben again");
    expect((await p.room()).seats.map((s) => s.name)).toEqual(["Asha", "Ben"]);
  });

  it("holds as many people as the game allows", async () => {
    const trumps = await setup(["A", "B", "C", "D"], { ...SETTINGS, game: "trumps" });
    await expect(trumps.join("u4", "E")).rejects.toThrow(/up to 4/);
    const noughts = await setup(["A", "B"], { ...SETTINGS, game: "noughts" });
    await expect(noughts.join("u2", "C")).rejects.toThrow(/up to 2/);
  });

  it("seats everyone who joins at the same moment", async () => {
    const p = await setup(["Asha"]);
    const joins = await Promise.allSettled(["B", "C", "D", "E", "F"].map((name) => p.join(name, name)));
    expect(joins.every((j) => j.status === "fulfilled")).toBe(true);
    expect(p.clashes()).toBeGreaterThan(0);
    expect((await p.room()).seats).toHaveLength(6);
  });

  it("only lets the host start, and only with two or more players", async () => {
    const p = await setup(["Asha"]);
    await expect(p.act(p.ids[0], { type: "start" })).rejects.toThrow(/at least 2/);
    await p.join("u1", "Ben");
    await expect(p.act("u1", { type: "start" })).rejects.toThrow(/Only the host/);
    await p.act(p.ids[0], { type: "start" });
    await expect(p.act(p.ids[0], { type: "start" })).rejects.toThrow(/already started/);
    await expect(p.join("late", "Late")).rejects.toThrow(/already started/);
  });

  it("makes the next person host when the host leaves the lobby", async () => {
    const p = await setup(["Asha", "Ben", "Cy"]);
    await p.act(p.ids[0], { type: "leave" });
    expect(hostOf(await p.room())!.name).toBe("Ben");
    await expect(p.act(p.ids[0], { type: "start" })).rejects.toThrow(/not in this room/);
  });

  it("gives everyone their own colour, and lets them change it before a match", async () => {
    const { act, room, ids } = await setup(["Ann", "Bob", "Cat"]);
    const colors = async () => (await room()).seats.map((s) => s.color);
    expect(await colors()).toEqual([0, 1, 2]);
    await act(ids[1], { type: "color", color: 11 });
    expect(await colors()).toEqual([0, 11, 2]);
    await expect(act(ids[2], { type: "color", color: 11 })).rejects.toThrow("Bob has grey");
    // Two phones going for the same colour at once: one gets it.
    const both = await Promise.allSettled([act(ids[0], { type: "color", color: 7 }), act(ids[2], { type: "color", color: 7 })]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    // A colour that was given up goes to whoever joins next.
    await act(ids[0], { type: "leave" });
    await act("u9", { type: "join", name: "Dee" });
    expect(new Set(await colors()).size).toBe(3);
    await act(ids[1], { type: "start" });
    const playing = await room();
    expect(sideColors(playing)).toEqual(playing.order.map((id) => playing.seats.find((s) => s.id === id)!.color));
    await expect(act(ids[1], { type: "color", color: 3 })).rejects.toThrow("before the next match");
    expect([12, -1, 1.5, "1", undefined].map((color) => parseAction({ type: "color", color }))).toEqual([null, null, null, null, null]);
  });

  it("lets only the host delete a room, and not during a match", async () => {
    const { server, code, act, ids } = await setup(["Ann", "Bob"]);
    expect(await server.remove(code, "stranger")).toBe(false);
    expect(await server.remove(code, ids[1])).toBe(false);
    await act(ids[0], { type: "start" });
    await expect(server.remove(code, ids[0])).rejects.toThrow("being played");
    // Once the other player has gone, there is nobody to interrupt.
    await act(ids[1], { type: "leave" });
    expect(await server.remove(code, ids[0])).toBe(true);
    await expect(act(ids[0], { type: "back" })).rejects.toThrow(RoomNotFoundError);
    expect(await server.remove(code, ids[0])).toBe(false);
  });

  it("lets whoever opened a room delete it once it is empty", async () => {
    const { server, code, act, ids } = await setup(["Ann", "Bob"]);
    for (const id of ids) await act(id, { type: "leave" });
    expect(await server.remove(code, ids[1])).toBe(false);
    expect(await server.remove(code, ids[0])).toBe(true);
  });

  it("reports a room that does not exist", async () => {
    const p = await setup(["Asha"]);
    await expect(p.server.act("ZZZZZ", "u1", { type: "join", name: "Ben" })).rejects.toThrow(RoomNotFoundError);
  });
});

describe("party draft", () => {
  it.each([
    ["ipl", 2],
    ["test", 3],
    ["odi", 6],
  ] as const)("plays a whole %s match with %i players under the normal rules", async (format, players) => {
    const p = await setup(["Asha", "Ben", "Cy", "Di", "Ed", "Flo"].slice(0, players), { ...SETTINGS, format });
    await p.act(p.ids[0], { type: "start" });
    for (let guard = 0; seatOnClock(await p.room()) && guard < 200; guard++) await playTurn(p);
    const room = await p.room();
    const { order, seats } = room;
    const duel = duelOf(room);
    expect(duel.status).toBe("finished");
    expect(duel.sides.map((s) => s.name)).toEqual(order.map((id) => seats.find((s) => s.id === id)!.name));
    const taken = duel.sides.flatMap((s) => s.draft.selections.map((x) => x.player.player.id));
    expect(new Set(taken).size).toBe(taken.length);
    for (const side of duel.sides) {
      if (side.draft.status === "complete") expect(validateTeam(side.draft.selections).valid).toBe(true);
    }
    expect(duelResult(duel).standings).toHaveLength(players);

    // Everyone gets the match in their own history, from their own side.
    expect(Object.keys(p.history).sort()).toEqual(p.ids);
    for (const [id, [entry, ...more]] of Object.entries(p.history)) {
      expect(more).toEqual([]);
      expect(entry).toMatchObject({ game: "draft", mode: "party", format });
      expect(entry.players[entry.me!].name).toBe(seats.find((x) => x.id === id)!.name);
      expect(entry.xis!.map((x) => x.name)).toEqual(entry.players.map((x) => x.name));
      expect(JSON.stringify(entry).length).toBeLessThan(20_000);
    }
  });

  it("rejects someone else's turn, a stranger and a move from another game", async () => {
    const p = await setup(["Asha", "Ben"]);
    await p.act("u0", { type: "start" });
    const { id, turn } = await p.onClock();
    const other = p.ids.find((x) => x !== id)!;
    await expect(p.act(other, { type: "roll", turn })).rejects.toThrow(/not your turn/);
    await expect(p.act("stranger", { type: "roll", turn })).rejects.toThrow(/not in this room/);
    await expect(p.act(id, { type: "pass", turn })).rejects.toThrow(/another game/);
    expect(partyRoll(await p.room())).toBeNull();
  });

  it("checks every pick on the server", async () => {
    const p = await setup(["Asha", "Ben"]);
    await p.act(p.ids[0], { type: "start" });
    const { id, turn } = await p.onClock();
    await expect(p.act(id, { type: "pick", turn, playerKey: "x", positionId: "opener-1" })).rejects.toThrow(/Roll first/);
    await p.act(id, { type: "roll", turn });
    const now = turnKey(await p.room())!;
    await expect(p.act(id, { type: "pick", turn: now, playerKey: "nobody", positionId: "opener-1" })).rejects.toThrow(/isn't in this roll/);
    const entry = (await p.options()).find((e) => e.available)!;
    const wrong = POSITIONS.find((pos) => !entry.openEligible.includes(pos))!;
    await expect(p.act(id, { type: "pick", turn: now, playerKey: entry.sp.key, positionId: wrong.id })).rejects.toThrow(/Not eligible/);
    await expect(p.act(id, { type: "skip", turn: now })).rejects.toThrow(/must be used/);
  });

  it("counts a double tap once", async () => {
    const p = await setup(["Asha", "Ben"]);
    await p.act(p.ids[0], { type: "start" });
    const { id, turn } = await p.onClock();
    await p.act(id, { type: "roll", turn });
    const now = turnKey(await p.room())!;
    const taps = await Promise.allSettled([1, 2, 3].map(() => p.act(id, { type: "reroll", turn: now })));
    expect(taps.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    const duel = duelOf(await p.room());
    expect(rerollsRemaining(duel.sides[activeSide(duel)!].draft)).toBe(1);
  });

  it("plays the turn once when time runs out, however many phones report it", async () => {
    const p = await setup(["Asha", "Ben", "Cy"]);
    await p.act(p.ids[0], { type: "start" });
    const { id, turn } = await p.onClock();
    p.wait(PARTY.tossSeconds + 59);
    await p.act(p.ids[1], { type: "timeout", turn });
    expect(turnKey(await p.room())).toBe(turn);
    p.wait(1);
    await Promise.all(p.ids.map((k) => p.act(k, { type: "timeout", turn })));
    const room = await p.room();
    expect(duelOf(room).turns).toHaveLength(1);
    expect(duelOf(room).sides[0].draft.selections).toHaveLength(1);
    expect(room.seats.filter((s) => s.away).map((s) => s.id)).toEqual([id]);
  });

  it("gives someone who is away a short clock until they come back", async () => {
    const p = await setup(["Asha", "Ben"]);
    await p.act(p.ids[0], { type: "start" });
    const { id: first, turn } = await p.onClock();
    p.wait(PARTY.tossSeconds + 60);
    await p.act(first, { type: "timeout", turn });
    await playTurn(p);
    await playTurn(p);
    // Snake order: the absent player is up again.
    let room = await p.room();
    expect(seatOnClock(room)!.id).toBe(first);
    expect(turnDeadline(room)! - Date.parse(room.turnStartedAt)).toBe(PARTY.awaySeconds * 1000);
    p.wait(3);
    await p.act(first, { type: "back" });
    room = await p.room();
    expect(turnDeadline(room)! - Date.parse(room.turnStartedAt)).toBe(60_000);
    expect(room.seats.some((s) => s.away)).toBe(false);
  });

  it("finishes the match when someone leaves, and drops them from the next one", async () => {
    const p = await setup(["Asha", "Ben", "Cy"]);
    await p.act(p.ids[0], { type: "start" });
    await expect(p.act(p.ids[1], { type: "lobby" })).rejects.toThrow(/Only the host/);
    await p.act(p.ids[0], { type: "leave" });
    await expect(p.act(p.ids[1], { type: "lobby" })).rejects.toThrow(/Finish this match/);
    for (let guard = 0; guard < 200; guard++) {
      const room = await p.room();
      const seat = seatOnClock(room);
      if (!seat) break;
      if (seat.away) {
        p.wait(PARTY.awaySeconds);
        await p.act(p.ids[1], { type: "timeout", turn: turnKey(room)! });
      } else await playTurn(p);
    }
    const done = await p.room();
    expect(duelOf(done).status).toBe("finished");
    expect(duelOf(done).sides).toHaveLength(3);
    await p.act(p.ids[1], { type: "lobby" });
    await p.join("u3", "Di");
    await p.act(p.ids[1], { type: "start" });
    const again = await p.room();
    expect(again.seats.map((s) => s.name)).toEqual(["Ben", "Cy", "Di"]);
    expect(again.matches).toBe(2);
    expect(duelOf(again).turns).toEqual([]);
  });
});

describe("changing the game between matches", () => {
  const change = (settings: Partial<PartySettings>): PartyAction => ({ type: "settings", settings: { ...SETTINGS, ...settings } });

  it("plays another game in another format, with the same people", async () => {
    const p = await setup(["Asha", "Ben"], { ...SETTINGS, game: "noughts" });
    await p.act("u0", { type: "start" });
    await expect(p.act("u0", change({ game: "trumps" }))).rejects.toThrow(/Finish this match/);
    for (let guard = 0; seatOnClock(await p.room()) && guard < 20; guard++) {
      const { id, turn } = await p.onClock();
      await p.act(id, { type: "pass", turn });
    }
    await expect(p.act("u1", change({ game: "trumps" }))).rejects.toThrow(/Only the host/);
    await p.act("u0", change({ game: "trumps", format: "odi", turnSeconds: 30, callsEach: 5 }));
    let room = await p.room();
    expect(room.match).toBeNull();
    expect(room.seats.map((s) => s.name)).toEqual(["Asha", "Ben"]);
    await p.act("u0", { type: "start" });
    room = await p.room();
    expect(room.match).toMatchObject({ game: "trumps", session: { format: "odi", callsEach: 5 } });
    expect(turnDeadline(room)! - Date.parse(room.turnStartedAt)).toBe(30_000);
    const entries = [{ at: "", moves: [{ type: "open" as const, settings: { ...SETTINGS, game: "noughts" as const } }, { type: "start" as const, order: [], seed: 1 }] }, { at: "", moves: [{ type: "settings" as const, settings: { ...SETTINGS, game: "trumps" as const, format: "odi" as const } }] }];
    expect(cardFormats(entries)).toEqual({ played: ["ipl"], next: "odi" });
  });

  it("changes in the lobby too, but not to a game with too few places", async () => {
    const p = await setup(["Asha", "Ben", "Cy"]);
    await expect(p.act("u0", change({ game: "noughts" }))).rejects.toThrow(/up to 2 players, and there are 3/);
    await p.act("u0", change({ format: "test" }));
    expect((await p.room()).settings.format).toBe("test");
    expect(parseAction({ type: "settings", settings: { ...SETTINGS, game: "chess" } })).toBeNull();
  });
});

describe("party trump cards", () => {
  const session = (r: PartyRoom) => r.match!.session as TrumpSession;

  it.each([["ipl", 2], ["test", 4]] as const)("plays a whole %s match with %i players", async (format, players) => {
    const p = await setup(["A", "B", "C", "D"].slice(0, players), { ...SETTINGS, game: "trumps", format });
    await p.act("u0", { type: "start" });
    for (let guard = 0; guard < 200; guard++) {
      const r = await p.room();
      const seat = seatOnClock(r);
      if (!seat) break;
      const turn = turnKey(r)!;
      const others = p.ids.filter((x) => x !== seat.id);
      if (currentRound(session(r)).stat) {
        await expect(p.act(others[0], { type: "next", turn })).rejects.toThrow(/not your turn/);
        await p.act(seat.id, { type: "next", turn });
      } else {
        const stat = TRUMP_STATS.find((s) => callBlocked(session(r), s.id) === null)!.id;
        await p.act(seat.id, { type: "call", turn, stat });
      }
    }
    const done = await p.room();
    expect(done.match!.session.status).toBe("finished");
    expect(p.history.u0[0].headline).toBe(summarize(done.match!).headline);
    expect(p.history.u0[0].players).toHaveLength(players);
  });

  it("calls for a player who runs out of time, then deals the next round without marking anyone away", async () => {
    const p = await setup(["A", "B"], { ...SETTINGS, game: "trumps" });
    await p.act("u0", { type: "start" });
    const { id, turn } = await p.onClock();
    p.wait(PARTY.tossSeconds + 60);
    await p.act("u0", { type: "timeout", turn });
    let r = await p.room();
    expect(currentRound(session(r)).stat).not.toBeNull();
    expect(r.seats.filter((s) => s.away).map((s) => s.id)).toEqual([id]);
    p.wait(PARTY.revealSeconds);
    await p.act("u0", { type: "timeout", turn: turnKey(r)! });
    r = await p.room();
    expect(session(r).rounds).toHaveLength(2);
    expect(r.seats.filter((s) => s.away)).toHaveLength(1);
  });
});

describe("party card clash", () => {
  const session = (r: PartyRoom) => r.match!.session as ClashSession;

  const CLASH_SETTINGS: PartySettings = { ...SETTINGS, game: "clash", turnSeconds: 30 };
  /** A legal card for someone in the room. */
  const cardFor = (r: PartyRoom, id: string) => {
    const s = session(r);
    const side = r.order.indexOf(id);
    return { type: "play" as const, turn: turnKey(r)!, cardId: s.hands[side][0].id, stat: side === currentRound(s).caller ? ("runs" as const) : null };
  };

  it("plays a whole match with everyone choosing at once, in any order", async () => {
    const p = await setup(["A", "B", "C"], CLASH_SETTINGS);
    await p.act("u0", { type: "start" });
    for (let guard = 0; guard < 200; guard++) {
      const r = await p.room();
      if (!isPlaying(r)) break;
      if (roundShown(session(r))) {
        await p.act(seatOnClock(r)!.id, { type: "next", turn: turnKey(r)! });
        continue;
      }
      // The leader is last every other round.
      const ids = seatsWaiting(r).map((s) => s.id);
      if (guard % 4 === 0) ids.reverse();
      const plays = ids.map((id) => [id, cardFor(r, id)] as const);
      // All of them were looking at the same round, and all of them count.
      for (const [id, action] of plays) await p.act(id, action);
      await expect(p.act(...(plays[0] as [string, PartyAction]))).rejects.toThrow(/moved on/);
    }
    const done = await p.room();
    expect(done.match!.session.status).toBe("finished");
    expect(p.history.u2[0]).toMatchObject({ game: "clash", headline: summarize(done.match!).headline });
  });

  it("takes six cards sent at the same moment, and one from nobody twice", async () => {
    const p = await setup(["A", "B", "C", "D", "E", "F"], CLASH_SETTINGS);
    await p.act("u0", { type: "start" });
    const r = await p.room();
    await p.act("u1", cardFor(r, "u1"));
    await expect(p.act("u1", cardFor(await p.room(), "u1"))).rejects.toThrow(/Only whoever|already played|Choose/);
    await Promise.all(p.ids.filter((id) => id !== "u1").map((id) => p.act(id, cardFor(r, id))));
    expect(roundShown(session(await p.room()))).toBe(true);
  });

  it("has one clock for the round, and plays for everyone who let it run out", async () => {
    const p = await setup(["A", "B", "C"], CLASH_SETTINGS);
    await p.act("u0", { type: "start" });
    let r = await p.room();
    const ends = turnDeadline(r)!;
    expect(ends - p.now()).toBe((PARTY.tossSeconds + 30) * 1000);
    p.wait(PARTY.tossSeconds + 10);
    await p.act("u0", cardFor(r, "u0"));
    r = await p.room();
    expect(turnDeadline(r)).toBe(ends);
    p.wait(20);
    // A card that left in time still counts.
    await p.act("u2", { type: "timeout", turn: turnKey(r)! });
    await p.act("u1", cardFor(r, "u1"));
    p.wait(CLASH.graceMs / 1000);
    await p.act("u2", { type: "timeout", turn: turnKey(r)! });
    r = await p.room();
    expect(roundShown(session(r))).toBe(true);
    expect(r.seats.map((s) => s.away)).toEqual([false, false, true]);
    p.wait(PARTY.revealSeconds);
    await p.act("u0", { type: "timeout", turn: turnKey(r)! });
    r = await p.room();
    expect(session(r).rounds).toHaveLength(2);
    // Nobody waits out the clock for someone who has gone.
    for (const id of ["u0", "u1"]) await p.act(id, cardFor(await p.room(), id));
    r = await p.room();
    expect(turnDeadline(r)! - p.now()).toBe((PARTY.handoverSeconds + PARTY.awaySeconds) * 1000);
  });

  it("still opens rooms from when cards were played in turn, with the longer times", async () => {
    const p = await setup(["A", "B"], CLASH_SETTINGS);
    await p.act("u0", { type: "start" });
    const r = await p.room();
    const s = session(r);
    const at = r.turnStartedAt;
    const entries: PartyEntry[] = [
      { at, moves: [{ type: "open", settings: { ...CLASH_SETTINGS, turnSeconds: 300 } }, ...["u0", "u1"].map((seat) => ({ type: "join" as const, seat, name: seat }))] },
      { at, moves: [{ type: "start", order: r.order, seed: s.seed }] },
      { at, moves: [{ type: "play", cardId: s.hands[0][0].id, stat: "runs" }] },
      { at, moves: [{ type: "play", cardId: s.hands[1][0].id, stat: null }] },
    ];
    expect(roundShown(session(replay("BCDFG", entries, getCardSet)))).toBe(true);
    // But nobody can choose one now.
    expect(parseSettings({ ...CLASH_SETTINGS, turnSeconds: 300 })).toBeNull();
    for (const turnSeconds of [20, 30, 45, 60]) expect(parseSettings({ ...CLASH_SETTINGS, turnSeconds })).not.toBeNull();
  });
});

describe("the toss", () => {
  it("never has the same person start twice running, even when the game changes", async () => {
    const p = await setup(["A", "B", "C"]);
    const starters: string[] = [];
    for (let i = 0; i < 40; i++) {
      const game = (["draft", "trumps", "clash"] as const)[i % 3];
      await p.act("u0", { type: "settings", settings: { ...SETTINGS, game } });
      await p.act("u0", { type: "start" });
      starters.push((await p.room()).order[0]);
      await p.act("u0", { type: "stop" });
    }
    expect(starters.some((id, i) => id === starters[i - 1])).toBe(false);
    expect(new Set(starters).size).toBe(3);
  });

  it("holds the first clock while it is shown", async () => {
    const p = await setup(["A", "B"]);
    await p.act("u0", { type: "start" });
    expect(turnDeadline(await p.room())! - p.now()).toBe((PARTY.tossSeconds + 60) * 1000);
  });
});

describe("party noughts and crosses", () => {
  const session = (r: PartyRoom) => r.match!.session as NoughtsSession;

  it("plays to a win, and gives every phone the same grid", async () => {
    const p = await setup(["A", "B"], { ...SETTINGS, game: "noughts" });
    await p.act("u0", { type: "start" });
    expect(session(await p.room()).rows).toEqual(session(await p.room()).rows);
    const people = groupPlayers(getCardSet("ipl").cards);
    for (let guard = 0; guard < 20; guard++) {
      const r = await p.room();
      const seat = seatOnClock(r);
      if (!seat) break;
      const s = session(r);
      const cell = s.cells.findIndex((c, i) => !c && canPlay(s, i));
      const player = answersFor(s, cell, people).find((x) => !s.turns.some((t) => t.playerId === x.id))!;
      await p.act(seat.id, { type: "answer", turn: turnKey(r)!, cell, playerId: player.id });
    }
    const done = session(await p.room());
    expect(done.status).toBe("finished");
    expect(p.history.u0).toHaveLength(1);
    expect(p.history.u1[0].players.map((x) => x.name).sort()).toEqual(["A", "B"]);
  });

  it("refuses an unknown player, and passes when time runs out", async () => {
    const p = await setup(["A", "B"], { ...SETTINGS, game: "noughts" });
    await p.act("u0", { type: "start" });
    const { id, turn } = await p.onClock();
    await expect(p.act(id, { type: "answer", turn, cell: 0, playerId: "nobody" })).rejects.toThrow(/Unknown player/);
    p.wait(PARTY.tossSeconds + 60);
    await p.act("u0", { type: "timeout", turn });
    expect(session(await p.room()).turns.map((t) => t.result)).toEqual(["passed"]);
  });
});

describe("party auction", () => {
  const auctionOf = (r: PartyRoom) => r.match!.session as AuctionSession;
  const SALE: PartySettings = { ...SETTINGS, game: "auction", turnSeconds: 10 };
  const lotKey = (r: PartyRoom) => actionKey(r, "bid")!;

  /** The XI rules hold for whoever is in the XI, whatever is on the bench. */
  const legal = (s: AuctionSession, i: number) => {
    const xi = auctionDraft(s, i).selections;
    const { maxOverseas, maxPerTeam } = FORMATS[s.format];
    expect(new Set(xi.map((x) => x.positionId)).size).toBe(xi.length);
    expect(xi.every((x) => eligiblePositionIds(x.player).includes(x.positionId))).toBe(true);
    if (maxOverseas !== null) expect(xi.filter((x) => x.player.player.overseas === "overseas").length).toBeLessThanOrEqual(maxOverseas);
    if (maxPerTeam !== null) for (const x of xi) expect(xi.filter((y) => y.player.season.franchiseId === x.player.season.franchiseId).length).toBeLessThanOrEqual(maxPerTeam);
  };
  /** Both buy whatever they can for the least, in turn, until the final XIs are to be picked. */
  const buyAll = async (p: Party) => {
    for (let guard = 0; guard < 600; guard++) {
      const r = await p.room();
      const s = auctionOf(r);
      if (s.choosing) return;
      const sides = guard % 2 ? [1, 0] : [0, 1];
      const buyer = sides.find((i) => canBid(s, i));
      const turn = lotKey(r);
      if (buyer !== undefined) await p.act(r.order[buyer], { type: "bid", turn, amount: 1 });
      const other = r.order.findIndex((_, i) => i !== buyer);
      if (lotKey(await p.room()) === turn && !auctionOf(await p.room()).choosing) await p.act(r.order[other], { type: "drop", turn });
    }
    throw new Error("The buying never ended.");
  };

  it.each([["ipl", 2], ["test", 3], ["t20", 6]] as const)("plays a whole %s auction with %i players", async (format, players) => {
    const p = await setup(["A", "B", "C", "D", "E", "F"].slice(0, players), { ...SALE, format });
    await p.act("u0", { type: "start" });
    for (let guard = 0; guard < 2500; guard++) {
      const r = await p.room();
      const s = auctionOf(r);
      if (s.status === "finished") break;
      const bidder = s.sides.findIndex((_, i) => canBid(s, i) && (guard * 7 + i) % 3 > 0);
      if (bidder >= 0 && (s.lot!.bid?.amount ?? 0) < 14) await p.act(r.order[bidder], { type: "bid", turn: lotKey(r), amount: Math.min(nextBid(s.lot!) + 0.75, maxBid(s.sides[bidder])) });
      else {
        for (const i of s.sides.keys()) legal(s, i);
        p.wait(s.choosing ? 100 : 20);
        await p.act("u0", { type: "timeout", turn: turnKey(r)! });
      }
    }
    const done = await p.room();
    const s = auctionOf(done);
    expect(s.status).toBe("finished");
    for (const [i, side] of s.sides.entries()) {
      expect(validateTeam(auctionDraft(s, i).selections, POSITIONS, format).valid).toBe(true);
      expect(side.purse).toBe(100 - side.picks.reduce((sum, x) => sum + x.price, 0));
      expect(side.purse).toBeGreaterThanOrEqual(0);
    }
    const sold = s.sales.filter((x) => x.side !== null).map((x) => x.player.player.id);
    expect(new Set(s.sales.map((x) => x.player.player.id)).size).toBe(s.sales.length);
    expect(sold).toHaveLength(players * AUCTION.squadSize);
    expect(s.sides.every((x) => benchOf(x).length === AUCTION.squadSize - 11)).toBe(true);
    expect(p.history.u0[0].xis!.every((x) => x.picks.length === 11)).toBe(true);
  });

  it("leaves players nobody bids for unsold, and ends when there is nobody left to sell", async () => {
    const p = await setup(["A", "B"], SALE);
    await p.act("u0", { type: "start" });
    let lots = 0;
    for (; auctionOf(await p.room()).status === "in-progress" && lots < 1000; lots++) {
      const turn = lotKey(await p.room());
      if (lots % 2) {
        p.wait(20);
        await p.act("u1", { type: "timeout", turn: turnKey(await p.room())! });
      } else for (const id of p.ids) await p.act(id, { type: "drop", turn });
    }
    const r = await p.room();
    const s = auctionOf(r);
    expect(s.status).toBe("finished");
    expect(s.sales).toHaveLength(lots);
    expect(lots).toBeGreaterThan(100);
    expect(s.sales.every((x) => x.side === null)).toBe(true);
    expect(s.sides.every((x) => x.picks.length === 0 && x.purse === AUCTION.purse)).toBe(true);
    expect(summarize(r.match!)).toMatchObject({ headline: "No result", winner: null });
  });

  it("takes the first of two equal bids, a late one still on its way, and nothing after the hammer", async () => {
    const p = await setup(["A", "B", "C"], SALE);
    await p.act("u0", { type: "start" });
    let r = await p.room();
    const first = lotKey(r);
    const able = r.order.filter((_, i) => canBid(auctionOf(r), i));
    if (able.length < 3) return; // Everyone's XI is empty, so everyone can.
    await p.act("u0", { type: "bid", turn: first, amount: 5 });
    await expect(p.act("u1", { type: "bid", turn: first, amount: 5 })).rejects.toThrow("A got to 5 first");
    await expect(p.act("u0", { type: "bid", turn: first, amount: 6 })).rejects.toThrow(/already have the highest/);
    await expect(p.act("u1", { type: "bid", turn: first, amount: 96.75 })).rejects.toThrow("The most you can bid is 96.5");
    await expect(p.act("u1", { type: "bid", turn: first, amount: 5.1 })).rejects.toThrow("steps of 25 lakh");
    // Opens after 3 seconds and runs for 10. The timer is not believed until the grace is over.
    p.wait(13.5);
    await p.act("u2", { type: "timeout", turn: turnKey(r = await p.room())! });
    expect(auctionOf(await p.room()).sales).toHaveLength(0);
    await p.act("u1", { type: "bid", turn: first, amount: 5.25 });
    await p.act("u0", { type: "bid", turn: first, amount: 5.5 });
    await p.act("u1", { type: "bid", turn: first, amount: 6 });
    r = await p.room();
    expect((turnDeadline(r)! - Date.parse(auctionOf(r).updatedAt)) / 1000).toBe(AUCTION.answerSeconds);
    // Once the others have passed there is nothing to wait for.
    await p.act("u0", { type: "drop", turn: first });
    await p.act("u2", { type: "drop", turn: first });
    r = await p.room();
    expect(auctionOf(r).sales).toMatchObject([{ side: r.order.indexOf("u1"), price: 6 }]);
    expect(auctionOf(r).lot).not.toBeNull();
    await expect(p.act("u2", { type: "bid", turn: first, amount: 7 })).rejects.toThrow("The hammer has fallen");
  });

  it("lets people rearrange their own XI, and keeps it that way when there is room", async () => {
    const p = await setup(["A", "B"], SALE);
    await p.act("u0", { type: "start" });
    const own = (r: PartyRoom, id = "u0") => auctionOf(r).sides[r.order.indexOf(id)];
    const fits = (side: AuctionSide, playerId: string) => POSITIONS.filter((x) => canMove(side, playerId, x.id, "ipl"));
    let moved = 0;
    let swapped = 0;
    for (let guard = 0; guard < 300 && own(await p.room()).picks.length < AUCTION.squadSize; guard++) {
      let r = await p.room();
      if (canBid(auctionOf(r), r.order.indexOf("u0"))) await p.act("u0", { type: "bid", turn: lotKey(r), amount: 1 });
      await p.act("u1", { type: "drop", turn: lotKey(r) });
      r = await p.room();
      for (const { player: { player: { id } }, positionId: from } of own(r).picks) {
        const to = fits(own(r), id)[0]?.id;
        if (!to) continue;
        const before = own(r);
        const other = before.picks.find((x) => x.positionId === to);
        await p.act("u0", { type: "move", playerId: id, to });
        const after = own((r = await p.room()));
        expect(after.picks.find((x) => x.player.player.id === id)!.positionId).toBe(to);
        legal(auctionOf(r), r.order.indexOf("u0"));
        if (other) expect(after.picks.find((x) => x.player.player.id === other.player.player.id)!.positionId).toBe(from);
        expect(after.purse).toBe(before.purse);
        expect(auctionDraft(auctionOf(r), r.order.indexOf("u0")).selections.every((x) => eligiblePositionIds(x.player).includes(x.positionId))).toBe(true);
        if (other) swapped++;
        else moved++;
        break;
      }
      const [first] = own(r).picks;
      if (!first) continue;
      const playerId = first.player.player.id;
      await expect(p.act("u1", { type: "move", playerId, to: "bowler" })).rejects.toThrow("can't move there");
      const wrong = POSITIONS.find((x) => !eligiblePositionIds(first.player).includes(x.id))!.id;
      for (const to of [wrong, first.positionId ?? "bench", "nowhere"]) await expect(p.act("u0", { type: "move", playerId, to })).rejects.toThrow("can't move there");
    }
    expect(moved).toBeGreaterThan(0);
    expect(moved + swapped).toBeGreaterThan(3);
    expect(own(await p.room()).picks).toHaveLength(AUCTION.squadSize);
  });

  it.each(["ipl", "test"] as const)("never moves an arranged %s squad when a new player joins it", async (format) => {
    const p = await setup(["A", "B"], { ...SALE, format });
    await p.act("u0", { type: "start" });
    const side = (await p.room()).order.indexOf("u0");
    const picks = async () => auctionOf(await p.room()).sides[side].picks;
    let benched = "";
    let joined = 0;
    for (let guard = 0; guard < 600 && !auctionOf(await p.room()).choosing; guard++) {
      const before = await picks();
      const r = await p.room();
      const turn = lotKey(r);
      const buyer = canBid(auctionOf(r), side) ? side : 1 - side;
      if (canBid(auctionOf(r), buyer)) await p.act(r.order[buyer], { type: "bid", turn, amount: 1 });
      if (lotKey(await p.room()) === turn) await p.act(r.order[1 - buyer], { type: "drop", turn });
      const after = await picks();
      if (benched) {
        // Everyone is where they were, on the bench too, also when the buying ends.
        expect(after.slice(0, before.length)).toEqual(before);
        joined += after.length - before.length;
        legal(auctionOf(await p.room()), side);
      } else if (after.length === 3) {
        benched = after.find((x) => x.positionId !== null)!.player.player.id;
        await p.act("u0", { type: "move", playerId: benched, to: "bench" });
      }
    }
    expect(joined).toBe(AUCTION.squadSize - 3);
    expect((await picks()).filter((x) => x.positionId !== null).length).toBeGreaterThan(0);
    // Whatever was left open is still filled when time runs out.
    p.wait(AUCTION.chooseSeconds + 10);
    await p.act("u1", { type: "timeout", turn: turnKey(await p.room())! });
    expect(auctionDraft(auctionOf(await p.room()), side).status).toBe("complete");
  });

  it("replays moves from before arranged squads were kept as they were played", async () => {
    const p = await setup(["A", "B"], SALE);
    await p.act("u0", { type: "start" });
    const r = await p.room();
    const side = r.order.indexOf("u0");
    const at = auctionOf(r).lot!.opensAt;
    const run = (keep?: true) => {
      const sale: PartyMove[] = [{ type: "bid", seat: "u0", amount: 1 }, { type: "hammer" }];
      const bought = sale.reduce((x, m) => applyMove(x, m, at), r);
      const playerId = auctionOf(bought).sides[side].picks[0].player.player.id;
      const benched = applyMove(bought, { type: "move", seat: "u0", playerId, to: "bench", ...(keep && { keep }) }, at);
      const other = getDataset("ipl").dataset.teamSeasons.flatMap((t) => getDataset("ipl").playerPool(t.franchiseId, t.season) ?? []).find((x) => x.player.id !== playerId && eligiblePositionIds(x).length > 0)!;
      const next = [{ type: "lot", player: other } as PartyMove, ...sale].reduce((x, m) => applyMove(x, m, at), benched);
      return auctionOf(next).sides[side].picks[0].positionId;
    };
    expect(run()).not.toBeNull();
    expect(run(true)).toBeNull();
  });

  it("lets everyone pick their XI from their squad, and ends when all have confirmed", async () => {
    const p = await setup(["A", "B"], SALE);
    await p.act("u0", { type: "start" });
    await expect(p.act("u0", { type: "ready", turn: turnKey(await p.room())! })).rejects.toThrow("aren't being picked now");
    await buyAll(p);
    let r = await p.room();
    const turn = turnKey(r)!;
    const own = () => auctionOf(r).sides[r.order.indexOf("u0")];
    expect(asDuel(auctionOf(r)).hideRatings).toBe(true);
    expect(own().picks).toHaveLength(AUCTION.squadSize);
    expect(auctionDraft(auctionOf(r), 0).selections).toHaveLength(11);

    const [gap] = own().picks.filter((x) => x.positionId !== null);
    await p.act("u0", { type: "move", playerId: gap.player.player.id, to: "bench" });
    await expect(p.act("u0", { type: "ready", turn })).rejects.toThrow("Fill every place");
    await p.act("u0", { type: "move", playerId: gap.player.player.id, to: gap.positionId! });
    await p.act("u0", { type: "ready", turn });
    // Changing your mind takes it back.
    await p.act("u0", { type: "move", playerId: gap.player.player.id, to: "bench" });
    await p.act("u0", { type: "move", playerId: gap.player.player.id, to: gap.positionId! });
    await p.act("u1", { type: "ready", turn });
    r = await p.room();
    expect(isPlaying(r)).toBe(true);
    expect(auctionOf(r).choosing!.ready).toEqual([r.order.indexOf("u1")]);
    const picked = own().picks;
    await p.act("u0", { type: "ready", turn });
    r = await p.room();
    expect(auctionOf(r).status).toBe("finished");
    expect(own().picks).toEqual(picked);
    expect(asDuel(auctionOf(r)).hideRatings).toBe(false);
    expect(p.history.u0[0].xis!.every((x) => x.picks.length === 11)).toBe(true);
    await expect(p.act("u0", { type: "move", playerId: gap.player.player.id, to: "bench" })).rejects.toThrow("over");
  });

  it("fills the gaps from the bench when time runs out", async () => {
    const p = await setup(["A", "B"], { ...SALE, format: "odi" });
    await p.act("u0", { type: "start" });
    await buyAll(p);
    let r = await p.room();
    const side = r.order.indexOf("u0");
    for (const x of auctionOf(r).sides[side].picks.filter((y) => y.positionId !== null)) await p.act("u0", { type: "move", playerId: x.player.player.id, to: "bench" });
    p.wait(AUCTION.chooseSeconds - 5);
    await p.act("u1", { type: "timeout", turn: turnKey(await p.room())! });
    expect(auctionDraft(auctionOf(await p.room()), side).selections).toHaveLength(0);
    p.wait(10);
    await p.act("u1", { type: "timeout", turn: turnKey(await p.room())! });
    r = await p.room();
    expect(auctionOf(r).status).toBe("finished");
    expect(auctionDraft(auctionOf(r), side).status).toBe("complete");
    legal(auctionOf(r), side);
  });

  it("ends once everyone still here is full, and gives nobody to people who left", async () => {
    const p = await setup(["A", "B"], SALE);
    await p.act("u0", { type: "start" });
    await p.act("u1", { type: "leave" });
    for (let guard = 0; guard < 60; guard++) {
      const r = await p.room();
      if (auctionOf(r).choosing) break;
      await p.act("u0", { type: "bid", turn: lotKey(r), amount: 1 });
    }
    await p.act("u0", { type: "ready", turn: turnKey(await p.room())! });
    const s = auctionOf(await p.room());
    expect(s.status).toBe("finished");
    const { order, match } = await p.room();
    expect(order.map((id, side) => [id, s.sides[side].picks.length]).sort()).toEqual([["u0", 15], ["u1", 0]]);
    expect(summarize(match!).winner).toBe(order.indexOf("u0"));
  });
});

describe("party who am I", () => {
  const who = (r: PartyRoom) => r.match!.session as WhoSession;
  const QUIZ: PartySettings = { ...SETTINGS, game: "whoami", turnSeconds: 8 };
  const secret = (r: PartyRoom) => unseal(whoRound(who(r))!.sealed)!;
  const tick = async (p: Party, seconds: number) => {
    p.wait(seconds);
    await p.act("u0", { type: "timeout", turn: turnKey(await p.room())! });
  };

  it("gives the points to the first to buzz with the right answer", async () => {
    const p = await setup(["A", "B", "C"], QUIZ);
    await p.act("u0", { type: "start" });
    let r = await p.room();
    const round = actionKey(r, "buzz")!;
    await tick(p, 7);
    expect(whoRound(who(await p.room()))!.clues).toHaveLength(1);
    await tick(p, 1);
    // A buzz that crosses with a clue still counts, and only the first of two does.
    await p.act("u1", { type: "buzz", turn: round });
    await expect(p.act("u2", { type: "buzz", turn: round })).rejects.toThrow("B buzzed first");
    r = await p.room();
    await expect(p.act("u2", { type: "guess", turn: turnKey(r)!, playerId: secret(r) })).rejects.toThrow("Buzz first");
    const wrong = getMysteries("ipl").find((m) => m.playerId !== secret(r))!;
    await p.act("u1", { type: "guess", turn: turnKey(r)!, playerId: wrong.playerId });
    await expect(p.act("u1", { type: "buzz", turn: round })).rejects.toThrow(/out until the next round/);
    await p.act("u2", { type: "buzz", turn: round });
    r = await p.room();
    await p.act("u2", { type: "guess", turn: turnKey(r)!, playerId: secret(r) });
    r = await p.room();
    expect(whoScores(who(r))[r.order.indexOf("u2")]).toBe(5);
    expect(whoRound(who(r))!.answer!.playerId).toBe(secret(r));
    await tick(p, WHOAMI.revealSeconds);
    expect(who(await p.room()).rounds).toHaveLength(2);
  });

  it("ends a round when everyone has missed, or when the clues run out, and then the match", async () => {
    const p = await setup(["A", "B"], QUIZ);
    await p.act("u0", { type: "start" });
    for (const id of p.ids) {
      await p.act(id, { type: "buzz", turn: actionKey(await p.room(), "buzz")! });
      await tick(p, WHOAMI.answerSeconds);
    }
    expect(whoPhase(who(await p.room()))).toBe("reveal");
    let steps = 0;
    for (; turnKey(await p.room()) && steps < 100; steps++) await tick(p, 8);
    // The first reveal, then four rounds of six clues and a reveal.
    expect(steps).toBe(1 + 4 * 7);
    const r = await p.room();
    expect(new Set(who(r).rounds.map((x) => x.answer!.playerId)).size).toBe(5);
    expect(p.history.u1[0]).toMatchObject({ game: "whoami", headline: "It's a draw" });
  });

  it("keeps the answer out of what phones can read", async () => {
    const p = await setup(["A", "B"], QUIZ);
    await p.act("u0", { type: "start" });
    const r = await p.room();
    const id = secret(r);
    expect(JSON.stringify(r)).not.toContain(id);
    expect(unseal("AAAA")).toBeNull();
    expect(seal(id)).not.toBe(seal(id));
  });

  it.each(["ipl", "odi", "test", "t20"] as const)("has six clues for every %s player, none of which name them", (format) => {
    const all = getMysteries(format);
    expect(all).toHaveLength(WHOAMI.poolSize);
    expect(new Set(all.map((m) => m.playerId)).size).toBe(all.length);
    for (const { name, clues } of all) {
      expect(clues).toHaveLength(WHOAMI.clues);
      expect(clues.join(" ")).not.toMatch(/undefined|null|NaN|—\./);
      expect(clues.join(" ").toLowerCase()).not.toContain(name.split(" ").at(-1)!.toLowerCase() + " ");
    }
  });
});

describe("party jersey number", () => {
  const who = (r: PartyRoom) => r.match!.session as WhoSession;
  const SHIRTS: PartySettings = { ...SETTINGS, game: "jersey", format: "odi", turnSeconds: 8 };

  it("shows a shirt, and takes anyone who wore it", async () => {
    const p = await setup(["A", "B"], SHIRTS);
    await p.act("u0", { type: "start" });
    let seenShared = false;
    const shirts: string[] = [];
    for (let guard = 0; isPlaying(await p.room()) && guard < 50; guard++) {
      let r = await p.room();
      const round = whoRound(who(r))!;
      const answer = getMysteries("odi", true).find((m) => m.playerId === unseal(round.sealed))!;
      expect(round.shirt).toEqual(answer.shirt);
      shirts.push(`${round.shirt!.team} ${round.shirt!.number}`);
      expect(JSON.stringify(r)).not.toContain(answer.playerId);
      const [other] = answer.alsoRight!;
      seenShared ||= !!other;
      await p.act("u1", { type: "buzz", turn: actionKey(r, "buzz")! });
      await p.act("u1", { type: "guess", turn: turnKey(await p.room())!, playerId: other ?? answer.playerId });
      r = await p.room();
      expect(whoRound(who(r))!.answer!.playerId).toBe(answer.playerId);
      expect(whoRound(who(r))!.winner).toBe(r.order.indexOf("u1"));
      p.wait(WHOAMI.revealSeconds);
      await p.act("u0", { type: "timeout", turn: turnKey(r)! });
    }
    expect(new Set(shirts).size).toBe(5);
    expect(p.history.u1[0]).toMatchObject({ game: "jersey", format: "odi" });
  });

  it.each(["odi", "t20"] as const)("has six clues for every %s shirt, none of which name the player", (format) => {
    const all = getMysteries(format, true);
    expect(all).toHaveLength(WHOAMI.poolSize);
    for (const { name, clues, line, shirt, alsoRight, playerId } of all) {
      expect(clues).toHaveLength(WHOAMI.clues);
      expect(clues[0]).toContain(`number ${shirt!.number} for ${shirt!.team}`);
      expect([...clues, line].join(" ")).not.toMatch(/undefined|null|NaN/);
      expect(clues.join(" ").toLowerCase()).not.toContain(name.split(" ").at(-1)!.toLowerCase() + " ");
      expect(alsoRight).not.toContain(playerId);
    }
    expect(all.some((m) => m.alsoRight!.length > 0)).toBe(true);
  });

  it("is only played where shirts have numbers", () => {
    expect(parseSettings({ ...SHIRTS, format: "test" })!.format).toBe("odi");
    expect(parseSettings({ ...SHIRTS, format: "t20" })!.format).toBe("t20");
  });
});

describe("party ring clash", () => {
  const RING: PartySettings = { ...SETTINGS, game: "ring", turnSeconds: 30 };
  const session = (r: PartyRoom) => r.match!.session as ClashSession;

  it("plays a whole match without the cricket cards, with some rounds left to the clock", async () => {
    const p = await setup(["A", "B", "C"], RING);
    await p.act("u0", { type: "start" });
    for (let guard = 0; guard < 200; guard++) {
      const r = await p.room();
      if (!isPlaying(r)) break;
      const s = session(r);
      if (roundShown(s)) await p.act(seatOnClock(r)!.id, { type: "next", turn: turnKey(r)! });
      else if (guard === 2) {
        p.wait(120);
        await p.act("u0", { type: "timeout", turn: turnKey(r)! });
        for (const id of p.ids) await p.act(id, { type: "back" });
      } else
        for (const { id } of seatsWaiting(r)) {
          const side = r.order.indexOf(id);
          await p.act(id, { type: "play", turn: turnKey(r)!, cardId: s.hands[side][0].id, stat: side === currentRound(s).caller ? "allTitles" : null });
        }
    }
    const done = await p.room();
    expect(done.match!.game).toBe("ring");
    expect(done.match!.session.status).toBe("finished");
    expect(p.history.u2[0]).toMatchObject({ game: "ring" });
  });

  it("deals no more cards than it has, when a room changes over from Card Clash", () => {
    expect(parseSettings({ ...RING, handSize: 20 })!.handSize).toBe(CLASH.maxRingHand);
    expect(parseSettings({ ...RING, game: "clash", handSize: 20 })!.handSize).toBe(20);
  });
});

describe("pausing a party draft", () => {
  const left = (r: PartyRoom, p: Party) => (turnDeadline(r)! - Math.max(p.now(), Date.parse(r.clockHeldUntil))) / 1000;

  it("stops the clock and all play, until anyone resumes", async () => {
    const p = await setup(["A", "B", "C"]);
    await p.act("u0", { type: "start" });
    let r = await p.room();
    const [first, second] = r.order;
    const turn = turnKey(r)!;
    p.wait(PARTY.tossSeconds + 20);
    expect(left(await p.room(), p)).toBe(40);
    await p.act(second, { type: "pause" });
    // Someone else pausing at the same moment changes nothing.
    await p.act(first, { type: "pause" });
    r = await p.room();
    expect(r.paused!.seat).toBe(second);
    expect(timeUpAt(r)).toBeNull();
    p.wait(600);
    await p.act(second, { type: "timeout", turn });
    await expect(p.act(first, { type: "roll", turn })).rejects.toThrow("The draft is paused");
    r = await p.room();
    expect(turnKey(r)).toBe(turn);
    expect(r.seats.some((s) => s.away)).toBe(false);
    await p.act(first, { type: "resume" });
    await p.act(second, { type: "resume" });
    r = await p.room();
    expect(r.paused).toBeNull();
    expect(left(r, p)).toBe(40);
    // A second pause, straight away, gives nobody more time.
    await p.act(first, { type: "pause" });
    p.wait(60);
    await p.act(first, { type: "resume" });
    p.wait(PARTY.handoverSeconds);
    expect(left(await p.room(), p)).toBe(40);
    await p.act(first, { type: "roll", turn });
  });

  it("is only for people playing a draft", async () => {
    const p = await setup(["A", "B"]);
    await expect(p.act("u0", { type: "pause" })).rejects.toThrow();
    await p.act("u0", { type: "start" });
    await expect(p.act("stranger", { type: "pause" })).rejects.toThrow(/not in this room/);
    const other = await setup(["A", "B"], { ...SETTINGS, game: "noughts" });
    await other.act("u0", { type: "start" });
    await expect(other.act("u0", { type: "pause" })).rejects.toThrow(/another game/);
  });
});

describe("ending a party match early", () => {
  it.each(["draft", "auction", "whoami", "trumps", "noughts", "clash", "jersey", "ring"] as const)("takes everyone in %s back to the lobby without a result", async (game) => {
    const time = GAMES[game].time.default;
    const p = await setup(["A", "B"], { ...SETTINGS, game, turnSeconds: time });
    await expect(p.act("u0", { type: "stop" })).rejects.toThrow(/already over/);
    await p.act("u0", { type: "start" });
    if (game === "draft") await p.act("u1", { type: "pause" });
    const turn = turnKey(await p.room())!;
    await expect(p.act("u1", { type: "stop" })).rejects.toThrow(/Only the host/);
    await p.act("u0", { type: "stop" });
    const r = await p.room();
    expect(r).toMatchObject({ match: null, order: [], paused: null });
    expect(r.seats.map((s) => s.name)).toEqual(["A", "B"]);
    // Someone's timer going off afterwards does nothing.
    p.wait(600);
    await p.act("u1", { type: "timeout", turn });
    expect(p.history).toEqual({});
    await p.act("u0", { type: "start" });
    expect((await p.room()).match?.game).toBe(game);
  });

  it("passes to the next person when the host has left, and drops whoever did", async () => {
    const p = await setup(["A", "B", "C"]);
    await p.act("u0", { type: "start" });
    await p.act("u0", { type: "leave" });
    await p.act("u1", { type: "stop" });
    expect((await p.room()).seats.map((s) => s.name)).toEqual(["B", "C"]);
  });
});

describe("reactions", () => {
  it("are sent by people in the room, and never touch the match", async () => {
    const p = await setup(["A", "B"]);
    await p.act("u0", { type: "start" });
    const before = turnKey(await p.room());
    await p.server.react(p.code, "u1", "🔥");
    await p.server.react(p.code, "u1", "😂");
    expect(p.reactions).toMatchObject([{ seat: "u1", emoji: "🔥" }, { seat: "u1", emoji: "😂" }]);
    expect(turnKey(await p.room())).toBe(before);
    await expect(p.server.react(p.code, "stranger", "🔥")).rejects.toThrow(/not in this room/);
    await p.act("u1", { type: "leave" });
    await expect(p.server.react(p.code, "u1", "🔥")).rejects.toThrow(/not in this room/);
    expect(["🔥", "🍕", "", null, "constructor"].map(isEmoji)).toEqual([true, false, false, false, false]);
  });
});
