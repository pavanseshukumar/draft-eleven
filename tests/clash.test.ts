import { describe, expect, it } from "vitest";
import { advanceClash, bestPlay, createClash, nextClash, playCard, roundShown, sidesToPlay, type ClashSession } from "@/domain/clash/clash";
import { FORMAT_IDS } from "@/domain/config/formats";
import { CLASH } from "@/domain/config/game-config";
import { sideOnClock, summarize, type Match } from "@/domain/match/match";
import { soundBetween } from "@/domain/match/sounds";
import { WRESTLERS } from "@/domain/ring/wrestlers";
import { currentRound, isWrestler, RING_STATS, trumpScores, trumpWinners, type PlayingCard } from "@/domain/trumps/trumps";
import { statText } from "@/components/trumps/trump-table";
import { getCardSet } from "@/server/dataset";

const NOW = "2026-01-01T00:00:00.000Z";
const NAMES = ["A", "B", "C", "D", "E", "F"];
const create = (players = 2, seed = 1, handSize = 7, format: (typeof FORMAT_IDS)[number] = "ipl") =>
  createClash("c", seed, NAMES.slice(0, players), getCardSet(format).cards, NOW, { format, handSize });

const step = (s: ClashSession): ClashSession => {
  if (roundShown(s)) return advanceClash(s, NOW);
  const [side] = sidesToPlay(s);
  const { cardId, stat } = bestPlay(s, side);
  return playCard(s, side, cardId, stat, NOW);
};
const playRound = (s: ClashSession): ClashSession => {
  do s = step(s);
  while (!roundShown(s));
  return s;
};

describe("Ring Clash", () => {
  const ring = (players: number, seed: number, handSize = 7) => createClash("r", seed, NAMES.slice(0, players), null, NOW, { format: "ipl", handSize });

  it("has a full card for every wrestler, apart from some weights", () => {
    expect(new Set(WRESTLERS.map((w) => w.id)).size).toBe(WRESTLERS.length);
    for (const w of WRESTLERS)
      for (const stat of RING_STATS) {
        const value = stat.value(w);
        if (value === null) expect(stat.id).toBe("weight");
        else expect(Number.isInteger(value) && value >= 0, `${w.name} ${stat.id}`).toBe(true);
      }
  });

  it("always finishes, with no card played twice, and is rarely level", () => {
    let rounds = 0;
    let level = 0;
    for (let seed = 0; seed < 60; seed++) {
      let s = ring(2 + (seed % 5), seed, [7, 11, CLASH.maxRingHand][seed % 3]);
      for (let guard = 0; s.status === "in-progress"; guard++) {
        expect(guard).toBeLessThan(400);
        s = step(s);
      }
      const ids = s.rounds.flatMap((r) => r.cards.map((c) => c!.id));
      expect(new Set(ids).size).toBe(ids.length);
      rounds += s.rounds.length;
      level += s.rounds.filter((r) => r.winner === null).length;
      expect(summarize({ game: "ring", session: s }).detail).not.toContain("Super Over");
    }
    expect(level / rounds).toBeLessThan(0.15);
  });

  it("takes only its own numbers, and no more cards than there are", () => {
    const s = ring(2, 1);
    expect(() => playCard(s, 0, s.hands[0][0].id, "runs", NOW)).toThrow(/no record/);
    expect(() => playCard(create(), 0, create().hands[0][0].id, "height", NOW)).toThrow(/no record/);
    expect(() => ring(6, 1, CLASH.maxRingHand + 1)).toThrow(/7 to 14/);
  });

  it("gives a round on debut to whoever started first", () => {
    const s = ring(2, 4);
    const shown = playCard(playCard(s, 0, s.hands[0][0].id, "debut", NOW), 1, s.hands[1][0].id, null, NOW);
    const [a, b] = currentRound(shown).cards.map((c) => (c && isWrestler(c) ? c.debut : NaN));
    expect(currentRound(shown).winner).toBe(a === b ? null : a < b ? 0 : 1);
  });

  it("writes heights, weights and years the way people say them", () => {
    const cena = WRESTLERS.find((w) => w.name === "John Cena")!;
    const text = (id: string) => statText(RING_STATS.find((s) => s.id === id)!, cena);
    expect(text("height")).toBe(`6'${cena.height - 72}"`);
    expect(text("weight")).toBe(`${cena.weight} lb`);
    expect(text("debut")).toBe(String(cena.debut));
  });
});

describe("Card Clash", () => {
  it("always finishes, with no card played twice, for every format and number of players", () => {
    for (const format of FORMAT_IDS)
      for (let seed = 0; seed < 15; seed++)
        for (const handSize of [7, 11, CLASH.maxHand]) {
          let s = create(2 + (seed % 5), seed, handSize, format);
          for (let guard = 0; s.status === "in-progress"; guard++) {
            expect(guard).toBeLessThan(400);
            s = step(s);
          }
          const ids = s.rounds.flatMap((r) => r.cards.map((c) => c!.id));
          expect(new Set(ids).size).toBe(ids.length);
          expect(summarize({ game: "clash", session: s }).winner).toBe(trumpWinners(s).length === 1 ? trumpWinners(s)[0] : null);
        }
  });

  it("deals everyone their own hand, and refuses sizes outside the limits", () => {
    const s = create(6, 3, 9);
    expect(s.hands.map((h) => h.length)).toEqual([9, 9, 9, 9, 9, 9]);
    expect(new Set(s.hands.flat().map((c) => c.id)).size).toBe(54);
    for (const size of [6, 21, 7.5]) expect(() => create(2, 1, size)).toThrow(/7 to 20/);
    expect(() => create(1)).toThrow(/2 to 6/);
  });

  it("takes cards in any order, and only the leader names a number", () => {
    const s = create(3);
    const [a, b] = [s.hands[0][4], s.hands[1][2]];
    expect(() => playCard(s, 0, a.id, null, NOW)).toThrow(/Choose a number/);
    expect(() => playCard(s, 0, b.id, "runs", NOW)).toThrow(/isn't in your hand/);
    expect(() => playCard(s, 1, b.id, "sixes", NOW)).toThrow(/Only whoever leads/);
    // The leader is the last to play here.
    const first = playCard(s, 2, s.hands[2][0].id, null, NOW);
    expect(sidesToPlay(first)).toEqual([0, 1]);
    expect(() => playCard(first, 2, s.hands[2][1].id, null, NOW)).toThrow(/already played/);
    expect(() => advanceClash(first, NOW)).toThrow(/Not everyone/);
    const shown = playCard(playCard(first, 1, b.id, null, NOW), 0, a.id, "runs", NOW);
    const { cards, winner } = currentRound(shown);
    expect(cards.map((c) => c!.id)).toEqual([a.id, b.id, s.hands[2][0].id]);
    expect(shown.hands.map((h) => h.length)).toEqual([6, 6, 6]);
    const runs = (c: PlayingCard | null) => (c && !isWrestler(c) ? c.runs : NaN);
    expect(runs(cards[winner!])).toBe(Math.max(...cards.map(runs)));
    expect(() => playCard(shown, 0, s.hands[0][0].id, "runs", NOW)).toThrow(/Everyone has played/);
  });

  it("carries on with a match saved when cards were played in turn", () => {
    const s = create(3);
    const led = playCard(s, 0, s.hands[0][0].id, "runs", NOW);
    const saved = { ...led, rounds: [{ ...currentRound(led), cards: [s.hands[0][0]] }] };
    expect(sidesToPlay(saved)).toEqual([1, 2]);
    const shown = playRound(saved);
    expect(currentRound(shown).cards).toHaveLength(3);
    expect(roundShown(shown)).toBe(true);
  });

  it("won't let the leader name a number their card doesn't have, but lets others throw such a card away", () => {
    const s = create();
    const blank = (c: (typeof s.hands)[0][0]) => ({ ...c, ballsBowled: 0, economy: null });
    const t = { ...s, hands: s.hands.map((h) => h.map((c, i) => (i === 0 ? blank(c) : { ...c, ballsBowled: 600, economy: 8 }))) };
    expect(() => playCard(t, 0, t.hands[0][0].id, "economy", NOW)).toThrow(/no record/);
    const shown = playCard(playCard(t, 0, t.hands[0][1].id, "economy", NOW), 1, t.hands[1][0].id, null, NOW);
    expect(currentRound(shown).winner).toBe(0);
  });

  it("never lets a card be played twice", () => {
    let s = create();
    const used = s.hands[0][0].id;
    s = playCard(s, 0, used, "runs", NOW);
    s = advanceClash(playCard(s, 1, s.hands[1][0].id, null, NOW), NOW);
    expect(() => playCard(s, 0, used, null, NOW)).toThrow(/isn't in your hand/);
  });

  it("passes the lead on each round, and lets a number be named again", () => {
    let s = create(3);
    const leads: number[] = [];
    for (let i = 0; i < 4; i++) {
      leads.push(currentRound(s).caller);
      expect(currentRound(s).players[0]).toBe(currentRound(s).caller);
      expect(sideOnClock({ game: "clash", session: s })).toBeNull();
      for (const side of sidesToPlay(s)) s = playCard(s, side, s.hands[side][0].id, side === currentRound(s).caller ? "matches" : null, NOW);
      expect(sideOnClock({ game: "clash", session: s })).toBe((i + 1) % 3);
      s = advanceClash({ ...s, rounds: s.rounds.map((r) => ({ ...r, winner: null })) }, NOW);
    }
    expect(leads).toEqual([0, 1, 2, 0]);
  });

  it("stops once the lead cannot be caught", () => {
    let s = create();
    const won = (m: ClashSession) => ({ ...m, rounds: m.rounds.map((r) => ({ ...r, winner: 0 })) });
    for (let i = 0; i < 3; i++) s = advanceClash(won(playRound(s)), NOW);
    const fourth = won(playRound(s));
    expect(trumpScores(fourth)).toEqual([4, 0]);
    expect(nextClash(fourth).kind).toBe("finish");
  });

  it("sends the leaders to a Super Over with new cards and a lead each", () => {
    let s = create(3);
    const winners = [0, 0, 0, 2, 2, 2, 1];
    for (let i = 0; i < 7; i++) {
      s = playRound(s);
      s = advanceClash({ ...s, rounds: s.rounds.map((r, j) => ({ ...r, winner: winners[j] })) }, NOW);
    }
    const { stage, players, cards } = currentRound(s);
    expect({ stage, players: [...players].sort(), cards }).toEqual({ stage: 1, players: [0, 2], cards: [] });
    expect(s.hands.map((h) => h.length)).toEqual([3, 0, 3]);
  });

  it("plays for someone who is out of time without using the secret number", () => {
    const s = create(2, 4);
    expect(bestPlay(s, 0).stat).not.toBeNull();
    const plays = (["runs", "matches", "catches", "wickets"] as const).map((stat) => bestPlay(playCard(s, 0, s.hands[0][0].id, stat, NOW), 1));
    for (const play of plays) expect(play).toEqual({ ...plays[0], stat: null });
  });

  it("is heard: a card going down, then all of them turned over", () => {
    const s = create();
    const one = step(s);
    const two = step(one);
    const m = (session: ClashSession): Match => ({ game: "clash", session });
    expect([soundBetween(m(s), m(one)), soundBetween(m(one), m(two)), soundBetween(m(two), m(step(two)))]).toEqual(["pick", "flip", null]);
  });
});
