import { describe, expect, it } from "vitest";
import { TRUMPS } from "@/domain/config/game-config";
import { createDuel } from "@/domain/duel/duel";
import { historyEntry, record, sideOnClock, summarize, type HistoryEntry, type Match } from "@/domain/match/match";
import { createNoughts, pass } from "@/domain/noughts/noughts";
import { advance, callStat, createTrumps, currentRound, TRUMP_STATS, callBlocked } from "@/domain/trumps/trumps";
import { getCardSet } from "@/server/dataset";

const AT = "2026-01-01T00:00:00.000Z";
const NAMES = ["Asha", "Ben"];

const trumps = (seed: number): Match => ({
  game: "trumps",
  session: createTrumps("m1", seed, NAMES, getCardSet("ipl").cards, AT, { format: "ipl", callsEach: TRUMPS.callOptions[0] }),
});

function playTrumps(m: Match): Match {
  while (m.game === "trumps" && m.session.status === "in-progress") {
    const s = m.session;
    const stat = TRUMP_STATS.find((x) => callBlocked(s, x.id) === null)!.id;
    m = { game: "trumps", session: currentRound(s).stat ? advance(s, AT) : callStat(s, stat, AT) };
  }
  return m;
}

describe("matches", () => {
  it("lets whoever calls next deal the next round", () => {
    const m = trumps(1);
    if (m.game !== "trumps") throw new Error();
    expect(sideOnClock(m)).toBe(0);
    const called: Match = { game: "trumps", session: callStat(m.session, "matches", AT) };
    expect(sideOnClock(called)).toBe(1);
  });

  it("says who won, best first, for any deal", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { winner, players, headline } = summarize(playTrumps(trumps(seed)));
      const scores = players.map((p) => Number(p.score));
      expect(scores).toEqual(scores.toSorted((a, b) => b - a));
      if (winner === null) expect(headline).toBe("It's a draw");
      else expect(headline).toBe(`${NAMES[winner]} wins`);
      expect(players[0].rank).toBe(1);
    }
  });

  it("calls a grid nobody answered a draw", () => {
    let session = createNoughts("m2", 3, NAMES, getCardSet("ipl"), AT, "ipl");
    while (session.status === "in-progress") session = pass(session, AT);
    const s = summarize({ game: "noughts", session });
    expect(s).toMatchObject({ winner: null, headline: "It's a draw", detail: "No three in a row, and 0 squares each." });
    expect(s.players.map((p) => p.rank)).toEqual([1, 1]);
  });

  it("has no result when nobody completes an XI", () => {
    const session = { ...createDuel("m3", 1, NAMES, AT), status: "finished" as const };
    const s = summarize({ game: "draft", session });
    expect(s.headline).toBe("No result");
    expect(s.players.map((p) => p.rank)).toEqual([null, null]);
  });
});

describe("history", () => {
  it("knows which player was you in a party, and nobody on a shared phone", () => {
    const m = playTrumps(trumps(2));
    const party = historyEntry(m, "party", 1);
    expect(party.players[party.me!].name).toBe("Ben");
    expect(historyEntry(m, "pass", null).me).toBeNull();
    // Saving the same match twice must land in the same place, and the key must be one the database accepts.
    expect(historyEntry(m, "party", 1).id).toBe(party.id);
    expect(party.id).toMatch(/^\d+-[A-Za-z0-9-]+$/);
  });

  it("counts only outright wins in party mode", () => {
    const entry = (me: number | null, ranks: (number | null)[]) =>
      ({ me, players: ranks.map((rank) => ({ name: "x", rank, score: "1" })) }) as HistoryEntry;
    const entries = [entry(0, [1, 2]), entry(1, [1, 2]), entry(0, [1, 1]), entry(1, [1, null]), entry(null, [1, 2])];
    expect(record(entries)).toEqual({ played: 4, won: 1 });
  });
});
