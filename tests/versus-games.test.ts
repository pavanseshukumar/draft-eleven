import { describe, expect, it } from "vitest";
import { buildCardSet } from "@/data/stat-cards";
import { groupPlayers, searchPlayers, type CardPlayer, type StatCard } from "@/domain/cards/cards";
import type { Format } from "@/domain/config/formats";
import { NOUGHTS, TRUMPS } from "@/domain/config/game-config";
import { FEATS, meets, teamCriterion } from "@/domain/noughts/criteria";
import {
  answer,
  answersFor,
  canPlay,
  cellCriteria,
  createNoughts,
  makeGrid,
  noughtsOutcome,
  pass,
  sideToPlay,
  stealsLeft,
  type NoughtsSession,
} from "@/domain/noughts/noughts";
import {
  advance,
  bestCard,
  callBlocked,
  callStat,
  createTrumps,
  currentRound,
  TRUMP_STATS,
  trumpScores,
  trumpWinners,
  type TrumpSession,
} from "@/domain/trumps/trumps";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { loadIndex, NOW } from "./helpers";

const SETS = {
  ipl: buildCardSet(loadIndex("historical").dataset),
  odi: buildCardSet(loadIndex("odi").dataset),
  test: buildCardSet(loadIndex("test").dataset),
  t20: buildCardSet(loadIndex("t20").dataset),
};
const DEMO = buildCardSet(loadIndex("demo").dataset);
const FORMATS = Object.keys(SETS) as Format[];
const find = (f: Format, name: string) => groupPlayers(SETS[f].cards).find((p) => p.name === name)!;

describe("career cards", () => {
  it("has one card per IPL player, with every franchise they played for", () => {
    const { dataset } = loadIndex("historical");
    expect(SETS.ipl.cards).toHaveLength(dataset.players.length);
    const dhoni = find("ipl", "MS Dhoni").cards[0];
    expect(dhoni.teams).toEqual(["csk", "rps"]);
    expect(dhoni.from).toBe(2008);
  });

  it("treats someone who played for two countries as one person with two cards", () => {
    const morgan = groupPlayers(SETS.odi.cards).filter((p) => p.name.endsWith("Morgan") && p.cards.length > 1);
    expect(morgan).toHaveLength(1);
    expect(morgan[0].cards.flatMap((c) => c.teams).sort()).toEqual(["odi-eng", "odi-ire"]);
  });

  it("finds players by full name, scorecard name or part of either", () => {
    const players = groupPlayers(SETS.ipl.cards);
    const names = (q: string) => searchPlayers(players, q).map((p) => p.name);
    expect(names("virat koh")).toEqual(["Virat Kohli"]);
    expect(names("v kohli")).toContain("Virat Kohli");
    expect(names("DHONI")).toContain("MS Dhoni");
    expect(names("k")).toEqual([]);
  });
});

/** Plays a whole match, calling the first stat allowed each time. */
function playTrumps(start: TrumpSession): TrumpSession {
  let s = start;
  for (let i = 0; s.status === "in-progress"; i++) {
    if (i > 100) throw new Error("The match never ended");
    const stat = TRUMP_STATS.find((t) => callBlocked(s, t.id) === null);
    if (!stat) throw new Error("The caller had nothing to call");
    s = advance(callStat(s, stat.id, NOW), NOW);
  }
  return s;
}

describe("career totals from Wikipedia", () => {
  const card = (f: Format, name: string) => find(f, name).cards[0];

  it("gives older players their full careers", () => {
    expect(card("test", "Sachin Tendulkar")).toMatchObject({ matches: 200, runs: 15921, hundreds: 51, from: 1989, to: 2013 });
    expect(card("odi", "Sachin Tendulkar")).toMatchObject({ matches: 463, runs: 18426, hundreds: 49, wickets: 154 });
    expect(card("test", "Brian Lara")).toMatchObject({ matches: 131, runs: 11953, highScore: 400 });
    expect(card("test", "Shane Warne")).toMatchObject({ matches: 145, wickets: 708 });
  });

  it("leaves strike rate and sixes blank when most of the career was not recorded", () => {
    expect(card("test", "Brian Lara")).toMatchObject({ sixes: null, strikeRate: null });
    expect(card("odi", "MS Dhoni").matches).toBe(350);
    expect(card("odi", "MS Dhoni").sixes).toBeGreaterThan(200);
  });

  it("never shows less than was counted ball by ball, and keeps the article it used", () => {
    for (const f of ["odi", "test", "t20"] as const)
      for (const ps of loadIndex(f).dataset.playerSeasons.filter((p) => p.recorded)) {
        const { bat, bowl, matches } = ps.recorded!;
        expect(ps.matches).toBeGreaterThan(matches);
        expect(ps.bat.runs).toBeGreaterThanOrEqual(bat.runs);
        expect(ps.bowl.wkts).toBeGreaterThanOrEqual(bowl.wkts);
        // A mistyped average shows up as too few dismissals.
        expect(ps.bat.outs! + 1).toBeGreaterThanOrEqual(bat.inns - bat.no);
        expect(ps.wikipedia!.title).toBeTruthy();
        expect(ps.span![0]).toBeLessThanOrEqual(ps.span![1]);
      }
  });

  it("rates every player with a real number", () => {
    for (const f of ["odi", "test", "t20"] as const)
      for (const t of loadIndex(f).dataset.teamSeasons)
        for (const sp of loadIndex(f).playerPool(t.franchiseId, 0)!) {
          const r = rateSeasonPlayer(sp);
          expect([r.overall, r.batting, r.bowling ?? 0].every(Number.isFinite), sp.player.name).toBe(true);
        }
  });

  it("does not cost a turn when a record is too incomplete to check", () => {
    const team = SETS.odi.teams.find((x) => x.id === "odi-wi")!;
    const s = createNoughts("n", 1, ["A", "B"], SETS.odi, NOW, "odi");
    const sixes = { kind: "feat" as const, id: "sixes-50", label: "50+ sixes" };
    const lara = find("odi", "Brian Lara");
    expect(lara.cards[0].sixes).toBeNull();
    expect(() => answer({ ...s, rows: [teamCriterion(team), ...s.rows.slice(1)], cols: [sixes, ...s.cols.slice(1)] }, 0, lara, NOW)).toThrow(/too incomplete/);
  });
});

describe("Trump Cards", () => {
  const create = (names = ["A", "B"], seed = 1, callsEach = 3, cards = SETS.ipl.cards) =>
    createTrumps("t", seed, names, cards, NOW, { format: "ipl", callsEach });

  it("always finishes, with something to call every round and no card dealt twice", () => {
    for (const format of FORMATS)
      for (let seed = 0; seed < 60; seed++) {
        const names = ["A", "B", "C", "D"].slice(0, 2 + (seed % 3));
        const s = playTrumps(create(names, seed, [...TRUMPS.callOptions, TRUMPS.maxCalls][seed % 5], SETS[format].cards));
        const ids = s.rounds.flatMap((r) => r.cards.map((c) => c.id));
        expect(new Set(ids).size).toBe(ids.length);
        const winners = trumpWinners(s);
        // A draw only after every Super Over there are cards for.
        if (winners.length > 1) expect(s.rounds.at(-1)!.stage === TRUMPS.maxSuperOvers || 200 - ids.length < winners.length ** 2).toBe(true);
      }
  });

  it("works on the small demo dataset", () => {
    expect(playTrumps(create(["A", "B", "C", "D"], 3, 5, DEMO.cards)).status).toBe("finished");
  });

  it("is won by the highest number, or the lowest for bowling average and economy", () => {
    const base = SETS.ipl.cards[0];
    const card = (o: Partial<StatCard>): StatCard => ({ ...base, ballsBowled: 500, innings: 50, ...o });
    expect(bestCard([card({ runs: 10 }), card({ runs: 20 })], "runs")).toBe(1);
    expect(bestCard([card({ economy: 7 }), card({ economy: 8 })], "economy")).toBe(0);
    expect(bestCard([card({ runs: 20 }), card({ runs: 20 })], "runs")).toBeNull();
    // Too few balls to have an economy rate: it cannot win.
    expect(bestCard([card({ economy: 2, ballsBowled: 6 }), card({ economy: 9 })], "economy")).toBe(1);
  });

  it("lets each player call a stat once, and alternates the call", () => {
    let s = create(["A", "B"], 5, 5);
    s = advance(callStat(s, "runs", NOW), NOW);
    expect(currentRound(s).caller).toBe(1);
    expect(callBlocked(s, "runs")).toBeNull();
    s = advance(callStat(s, "runs", NOW), NOW);
    expect(currentRound(s).caller).toBe(0);
    expect(callBlocked(s, "runs")).toBe("used");
    expect(() => callStat(s, "runs", NOW)).toThrow(/already called/);
  });

  it("brings a stat back once the caller has used all the others on their card", () => {
    let s = create(["A", "B"], 5, 12);
    // Nobody scores, so the match runs its full length.
    while (currentRound(s).stage === 0 && s.status === "in-progress") {
      const { caller } = currentRound(s);
      const open = TRUMP_STATS.filter((t) => callBlocked(s, t.id) === null);
      expect(open.length).toBeGreaterThan(0);
      const times = (id: string) => s.rounds.filter((r) => r.caller === caller && r.stat === id).length;
      const onCard = TRUMP_STATS.filter((t) => t.value(currentRound(s).cards[currentRound(s).players.indexOf(caller)]) !== null);
      expect(Math.max(...open.map((t) => times(t.id)))).toBe(Math.min(...onCard.map((t) => times(t.id))));
      s = callStat(s, open[0].id, NOW);
      s = advance({ ...s, rounds: s.rounds.map((r) => ({ ...r, winner: null })) }, NOW);
    }
    expect(s.rounds.filter((r) => r.stage === 0)).toHaveLength(24);
  });

  it("needs a call before moving on, and refuses a second call", () => {
    const s = create();
    expect(() => advance(s, NOW)).toThrow(/Call a stat/);
    expect(() => callStat(callStat(s, "runs", NOW), "wickets", NOW)).toThrow(/already been called/);
  });

  it("sends only the players level at the top to a Super Over", () => {
    const base = create(["A", "B", "C"], 1, 3);
    const template = callStat(base, "matches", NOW).rounds[0];
    const winners = [0, 0, 0, 1, 1, 1, 2, 2, null];
    const rounds = winners.map((winner, i) => ({ ...template, caller: i % 3, winner }));
    const s = advance({ ...base, rounds }, NOW);
    expect(trumpScores(s)).toEqual([3, 3, 2]);
    expect(currentRound(s)).toMatchObject({ stage: 1, players: [0, 1], caller: 0 });
    expect(currentRound(s).cards).toHaveLength(2);
  });

  it("stops once the lead cannot be caught", () => {
    const base = create(["A", "B"], 1, 3);
    const template = callStat(base, "matches", NOW).rounds[0];
    const after = (n: number) =>
      advance({ ...base, rounds: Array.from({ length: n }, (_, i) => ({ ...template, caller: i % 2, winner: 0 })) }, NOW);
    expect(after(3).status).toBe("in-progress");
    expect(after(4).status).toBe("finished");
  });
});

describe("Noughts & Crosses", () => {
  const players = groupPlayers(SETS.ipl.cards);
  const create = (seed = 1) => createNoughts("n", seed, ["A", "B"], SETS.ipl, NOW, "ipl");
  const right = (s: NoughtsSession, cell: number): CardPlayer => {
    const used = new Set(s.turns.map((t) => t.playerId));
    return answersFor(s, cell, players).find((p) => !used.has(p.id))!;
  };
  const wrong = (s: NoughtsSession, cell: number): CardPlayer => {
    const ok = new Set(answersFor(s, cell, players).map((p) => p.id));
    return players.find((p) => !ok.has(p.id))!;
  };
  const claim = (s: NoughtsSession, ...cells: number[]) => cells.reduce((m, c) => answer(m, c, right(m, c), NOW), s);

  it("makes grids where every square has several answers, in every format", () => {
    for (const format of FORMATS) {
      const own = groupPlayers(SETS[format].cards);
      for (let seed = 0; seed < 40; seed++) {
        const s = createNoughts("n", seed, ["A", "B"], SETS[format], NOW, format);
        expect(new Set([...s.rows, ...s.cols].map((c) => c.id)).size).toBe(6);
        for (let cell = 0; cell < 9; cell++) expect(answersFor(s, cell, own).length).toBeGreaterThanOrEqual(NOUGHTS.minAnswers[0]);
      }
    }
    expect(makeGrid(1, DEMO, "ipl").rows).toHaveLength(3);
  });

  it("only offers feats that somebody has achieved, with ids that are not repeated", () => {
    for (const format of FORMATS) {
      expect(new Set(FEATS[format].map((f) => f.id)).size).toBe(FEATS[format].length);
      for (const f of FEATS[format])
        expect(SETS[format].cards.some((c) => meets(c, { kind: "feat", id: f.id, label: f.label }, format)), `${format} ${f.id}`).toBe(true);
    }
  });

  it("gives the square for a right answer and passes the turn either way", () => {
    let s = claim(create(), 4);
    expect(s.cells[4]).toMatchObject({ side: 0 });
    expect(sideToPlay(s)).toBe(1);
    s = answer(s, 0, wrong(s, 0), NOW);
    expect(s.cells[0]).toBeNull();
    expect(s.turns.at(-1)).toMatchObject({ result: "missed" });
    expect(s.turns.at(-1)!.failed.length).toBeGreaterThan(0);
    expect(sideToPlay(s)).toBe(0);
  });

  it("never lets a player be used twice", () => {
    const s = create();
    const first = right(s, 0);
    expect(() => answer(answer(s, 0, first, NOW), 1, first, NOW)).toThrow(/already been used/);
  });

  it("is won by three in a row", () => {
    const s = claim(create(), 0, 3, 1, 4, 2);
    expect(s.status).toBe("finished");
    expect(noughtsOutcome(s)).toEqual({ kind: "win", winner: 0, by: "line" });
    expect(() => pass(s, NOW)).toThrow(/over/);
  });

  it("allows one steal each, used up even when it fails", () => {
    let s = claim(create(), 0);
    expect(canPlay(s, 0)).toBe(true);
    s = answer(s, 0, right(s, 0), NOW);
    expect(s.cells[0]!.side).toBe(1);
    expect(stealsLeft(s, 1)).toBe(0);
    s = answer(s, 0, wrong(s, 0), NOW);
    expect(s.cells[0]!.side).toBe(1);
    expect(stealsLeft(s, 0)).toBe(0);
    s = pass(s, NOW);
    expect(canPlay(s, 0)).toBe(false);
    expect(canPlay(s, 1)).toBe(true);
  });

  it("goes to squares held when the grid fills up or nobody can answer", () => {
    // X O X / X O O / O X X: no line.
    const full = claim(create(), 0, 1, 2, 4, 3, 5, 7, 6, 8);
    expect(full.status).toBe("finished");
    expect(noughtsOutcome(full)).toEqual({ kind: "win", winner: 0, by: "squares" });
    let stuck = create();
    for (let i = 0; i < NOUGHTS.maxBlankTurns; i++) stuck = pass(stuck, NOW);
    expect(stuck.status).toBe("finished");
    expect(noughtsOutcome(stuck)).toEqual({ kind: "draw" });
  });

  it("does not combine two countries' records to fit a square", () => {
    const s = createNoughts("n", 1, ["A", "B"], SETS.odi, NOW, "odi");
    const [row, col] = cellCriteria(s, 0);
    const fitsBoth = SETS.odi.cards.find((c) => meets(c, row, "odi") && meets(c, col, "odi"))!;
    const other = SETS.odi.cards.find((c) => meets(c, row, "odi") && !meets(c, col, "odi"))!;
    const two: CardPlayer = { id: "x", name: "X", hint: null, cards: [{ ...fitsBoth, teams: ["elsewhere"] }, other] };
    expect(answer(s, 0, two, NOW).turns[0]).toMatchObject({ result: "missed", failed: [] });
  });
});
