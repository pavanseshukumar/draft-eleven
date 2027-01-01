import { describe, expect, it } from "vitest";
import { advanceClash, bestPlay, createClash, nextClash, playCard, roundShown, sideToPlayCard, type ClashSession } from "@/domain/clash/clash";
import { FORMAT_IDS } from "@/domain/config/formats";
import { CLASH } from "@/domain/config/game-config";
import { sideOnClock, summarize, type Match } from "@/domain/match/match";
import { soundBetween } from "@/domain/match/sounds";
import { currentRound, trumpScores, trumpWinners } from "@/domain/trumps/trumps";
import { getCardSet } from "@/server/dataset";

const NOW = "2026-01-01T00:00:00.000Z";
const NAMES = ["A", "B", "C", "D", "E", "F"];
const create = (players = 2, seed = 1, handSize = 7, format: (typeof FORMAT_IDS)[number] = "ipl") =>
  createClash("c", seed, NAMES.slice(0, players), getCardSet(format).cards, NOW, { format, handSize });

const step = (s: ClashSession): ClashSession => {
  if (roundShown(s)) return advanceClash(s, NOW);
  const { cardId, stat } = bestPlay(s);
  return playCard(s, cardId, stat, NOW);
};
const playRound = (s: ClashSession): ClashSession => {
  do s = step(s);
  while (!roundShown(s));
  return s;
};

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
          const ids = s.rounds.flatMap((r) => r.cards.map((c) => c.id));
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

  it("has the leader name a number, and the others answer with any card of their own", () => {
    const s = create(3);
    const [a, b] = [s.hands[0][4], s.hands[1][2]];
    expect(() => playCard(s, a.id, null, NOW)).toThrow(/Choose a number/);
    expect(() => playCard(s, b.id, "runs", NOW)).toThrow(/isn't in your hand/);
    const led = playCard(s, a.id, "runs", NOW);
    expect(sideToPlayCard(led)).toBe(1);
    expect(led.hands[0]).toHaveLength(6);
    expect(() => playCard(led, b.id, "sixes", NOW)).toThrow(/has been named/);
    expect(() => advanceClash(led, NOW)).toThrow(/Not everyone/);
    const shown = playCard(playCard(led, b.id, null, NOW), s.hands[2][0].id, null, NOW);
    const { cards, winner } = currentRound(shown);
    expect(cards[winner!].runs).toBe(Math.max(...cards.map((c) => c.runs)));
    expect(() => playCard(shown, s.hands[0][0].id, "runs", NOW)).toThrow(/Everyone has played/);
  });

  it("won't let the leader name a number their card doesn't have, but lets others throw such a card away", () => {
    const s = create();
    const blank = (c: (typeof s.hands)[0][0]) => ({ ...c, ballsBowled: 0, economy: null });
    const t = { ...s, hands: s.hands.map((h) => h.map((c, i) => (i === 0 ? blank(c) : { ...c, ballsBowled: 600, economy: 8 }))) };
    expect(() => playCard(t, t.hands[0][0].id, "economy", NOW)).toThrow(/no record/);
    const shown = playCard(playCard(t, t.hands[0][1].id, "economy", NOW), t.hands[1][0].id, null, NOW);
    expect(currentRound(shown).winner).toBe(0);
  });

  it("never lets a card be played twice", () => {
    let s = create();
    const used = s.hands[0][0].id;
    s = playCard(s, used, "runs", NOW);
    s = advanceClash(playCard(s, s.hands[1][0].id, null, NOW), NOW);
    s = playCard(s, s.hands[1][0].id, "runs", NOW);
    expect(sideToPlayCard(s)).toBe(0);
    expect(() => playCard(s, used, null, NOW)).toThrow(/isn't in your hand/);
  });

  it("passes the lead on each round, and lets a number be named again", () => {
    let s = create(3);
    const leads: number[] = [];
    for (let i = 0; i < 4; i++) {
      leads.push(currentRound(s).caller);
      expect(currentRound(s).players[0]).toBe(currentRound(s).caller);
      s = playCard(s, s.hands[sideToPlayCard(s)][0].id, "matches", NOW);
      while (!roundShown(s)) s = playCard(s, s.hands[sideToPlayCard(s)][0].id, null, NOW);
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
    expect(bestPlay(s).stat).not.toBeNull();
    const plays = (["runs", "matches", "catches", "wickets"] as const).map((stat) => bestPlay(playCard(s, s.hands[0][0].id, stat, NOW)));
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
