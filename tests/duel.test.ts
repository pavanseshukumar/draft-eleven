import { describe, expect, it } from "vitest";
import { POSITIONS } from "@/domain/config/game-config";
import { DraftRuleError, rerollsRemaining, type DraftSession } from "@/domain/draft/draft";
import {
  activeSide,
  createDuel,
  duelCanSkip,
  duelEvaluate,
  duelReroll,
  duelResult,
  duelRoll,
  duelSelect,
  duelSkip,
  pendingRollFor,
  sideForSlot,
  upcomingTurns,
  type DuelSession,
} from "@/domain/duel/duel";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { validateTeam } from "@/domain/team/validation";
import { findSeasonPlayer, loadIndex, NOW } from "./helpers";

const idx = loadIndex("historical");
const { franchises, teamSeasons } = idx.dataset;

/** Every team greedily takes the best available player each turn. */
function playOut(seed: number, names = ["Asha", "Ben"]): DuelSession {
  let duel = createDuel("duel", seed, names, NOW);
  for (let guard = 0; duel.status === "in-progress" && guard < 200; guard++) {
    duel = duelRoll(duel, franchises, teamSeasons, NOW);
    const roll = pendingRollFor(duel)!;
    const entries = duelEvaluate(duel, idx.playerPool(roll.franchiseId, roll.season)!);
    const best = entries
      .filter((e) => e.available)
      .sort((a, b) => rateSeasonPlayer(b.sp).overall - rateSeasonPlayer(a.sp).overall)[0];
    duel = best ? duelSelect(duel, best.sp, best.openEligible[0].id, NOW) : duelSkip(duel, entries, NOW);
  }
  return duel;
}

/** Give `side` a pending roll for a specific team-season (bypassing the RNG). */
function forceRoll(duel: DuelSession, side: number, franchiseId: string, season: number): DuelSession {
  const d = duel.sides[side].draft;
  const ts = teamSeasons.find((t) => t.franchiseId === franchiseId && t.season === season)!;
  const draft: DraftSession = {
    ...d,
    rolls: [...d.rolls, { index: d.rolls.length, franchiseId, season, teamName: ts.name, rolledAt: NOW, resolution: null }],
  };
  const sides = [...duel.sides] as DuelSession["sides"];
  sides[side] = { ...sides[side], draft };
  return { ...duel, sides };
}

describe("versus snake draft", () => {
  it("snakes the turn order A, B, B, A, A, B, B, A", () => {
    expect(Array.from({ length: 8 }, (_, i) => sideForSlot(i, 2))).toEqual([0, 1, 1, 0, 0, 1, 1, 0]);
  });

  it("snakes through every team when there are more than two", () => {
    expect(Array.from({ length: 9 }, (_, i) => sideForSlot(i, 3))).toEqual([0, 1, 2, 2, 1, 0, 0, 1, 2]);
    for (let n = 2; n <= 6; n++) {
      const round = Array.from({ length: n }, (_, i) => i);
      const slots = Array.from({ length: 2 * n }, (_, i) => sideForSlot(i, n));
      expect(slots).toEqual([...round, ...[...round].reverse()]);
    }
  });

  it("takes 2 to 6 teams, names blanks and keeps names distinct", () => {
    expect(() => createDuel("d", 1, ["Asha"], NOW)).toThrow(/2 to 6 teams/);
    expect(() => createDuel("d", 1, Array(7).fill(""), NOW)).toThrow(/2 to 6 teams/);
    const duel = createDuel("d", 1, ["Asha", "", "asha", "Asha (2)", "", "Zed"], NOW);
    const names = duel.sides.map((s) => s.name);
    expect(names.slice(0, 2)).toEqual(["Asha", "Player 2"]);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(6);
    expect(new Set(duel.sides.map((s) => s.draft.seed)).size).toBe(6);
  });

  it("remembers whether ratings are hidden, and shows them by default", () => {
    expect(createDuel("d", 1, ["A", "B"], NOW).hideRatings).toBe(false);
    expect(createDuel("d", 1, ["A", "B"], NOW, { hideRatings: true }).hideRatings).toBe(true);
  });

  it("only lets the side on the clock roll, and the roll counts against that side", () => {
    let duel = createDuel("d", 7, ["Asha", "Ben"], NOW);
    expect(activeSide(duel)).toBe(0);
    duel = duelRoll(duel, franchises, teamSeasons, NOW);
    expect(duel.sides[0].draft.rolls).toHaveLength(1);
    expect(duel.sides[1].draft.rolls).toHaveLength(0);
    // Rolling again before resolving is refused; only a reroll can replace it.
    expect(() => duelRoll(duel, franchises, teamSeasons, NOW)).toThrow(DraftRuleError);
  });

  it("gives each side its own two rerolls, and a reroll keeps the turn", () => {
    let duel = duelRoll(createDuel("d", 7, ["Asha", "Ben"], NOW), franchises, teamSeasons, NOW);
    duel = duelReroll(duelReroll(duel, franchises, teamSeasons, NOW), franchises, teamSeasons, NOW);
    expect(activeSide(duel)).toBe(0);
    expect(duel.turns).toHaveLength(0);
    expect(duel.sides.map((s) => rerollsRemaining(s.draft))).toEqual([0, 2]);
    expect(() => duelReroll(duel, franchises, teamSeasons, NOW)).toThrow(/No rerolls left/);
    // The turn is logged against the roll that was actually used.
    const roll = pendingRollFor(duel)!;
    const entries = duelEvaluate(duel, idx.playerPool(roll.franchiseId, roll.season)!);
    const pick = entries.find((e) => e.available)!;
    duel = duelSelect(duel, pick.sp, pick.openEligible[0].id, NOW);
    expect(duel.turns).toEqual([{ slot: 0, side: 0, rollIndex: 2 }]);
    expect(activeSide(duel)).toBe(1);
  });

  it("takes a drafted player off the board for the opponent, in every season", () => {
    let duel = createDuel("d", 1, ["Asha", "Ben"], NOW);
    duel = forceRoll(duel, 0, "rcb", 2016);
    const kohli2016 = findSeasonPlayer(idx, "V Kohli", "rcb", 2016);
    duel = duelSelect(duel, kohli2016, "top-order", NOW);
    expect(activeSide(duel)).toBe(1);

    duel = forceRoll(duel, 1, "rcb", 2013);
    const entries = duelEvaluate(duel, idx.playerPool("rcb", 2013)!);
    const kohli = entries.find((e) => e.sp.player.id === kohli2016.player.id)!;
    expect(kohli.available).toBe(false);
    expect(kohli.unavailableReason).toBe("taken");
    expect(kohli.unavailableText).toContain("Asha");
    const kohli2013 = findSeasonPlayer(idx, "V Kohli", "rcb", 2013);
    expect(() => duelSelect(duel, kohli2013, "top-order", NOW)).toThrow(/Drafted by Asha/);
  });

  it("keeps positions per side: the opponent can still fill a position you have filled", () => {
    let duel = createDuel("d", 2, ["Asha", "Ben"], NOW);
    duel = forceRoll(duel, 0, "mi", 2020);
    duel = duelSelect(duel, findSeasonPlayer(idx, "JJ Bumrah", "mi", 2020), "fast-1", NOW);
    duel = forceRoll(duel, 1, "mi", 2020);
    duel = duelSelect(duel, findSeasonPlayer(idx, "TA Boult", "mi", 2020), "fast-1", NOW);
    expect(duel.sides[0].draft.selections[0].positionId).toBe("fast-1");
    expect(duel.sides[1].draft.selections[0].positionId).toBe("fast-1");
    // Snake: B picks again straight away.
    expect(activeSide(duel)).toBe(1);
  });

  it("plays a whole duel to a result with valid, disjoint XIs", () => {
    let finishedWithResult = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const duel = playOut(seed);
      expect(duel.status).toBe("finished");
      const [a, b] = duel.sides.map((s) => s.draft);
      const idsA = new Set(a.selections.map((s) => s.player.player.id));
      expect(b.selections.some((s) => idsA.has(s.player.player.id))).toBe(false);
      for (const d of [a, b]) {
        expect(new Set(d.selections.map((s) => s.positionId)).size).toBe(d.selections.length);
        if (d.status === "complete") {
          expect(validateTeam(d.selections, POSITIONS).valid).toBe(true);
        }
      }
      // While both sides are drafting, turns follow the snake exactly.
      for (const t of duel.turns) expect(t.side).toBe(sideForSlot(t.slot, 2));
      const r = duelResult(duel);
      if (r.outcome.kind === "win") {
        finishedWithResult++;
        if (r.outcome.by === "rating") {
          expect(r.scores[r.outcome.winner].strength.overall).toBeGreaterThan(r.scores[1 - r.outcome.winner].strength.overall);
        }
      }
    }
    expect(finishedWithResult).toBeGreaterThan(6);
  });

  it.each([3, 4, 5, 6])("plays a whole %i-team match with valid, disjoint XIs and ordered standings", (n) => {
    const names = ["Asha", "Ben", "Cy", "Dev", "Eli", "Fay"].slice(0, n);
    let complete = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const duel = playOut(seed, names);
      expect(duel.status).toBe("finished");
      const ids = duel.sides.flatMap((s) => s.draft.selections.map((x) => x.player.player.id));
      expect(new Set(ids).size).toBe(ids.length);
      for (const t of duel.turns) expect(t.side).toBe(sideForSlot(t.slot, n));
      for (const { draft } of duel.sides) {
        if (draft.status !== "complete") continue;
        complete++;
        expect(validateTeam(draft.selections, POSITIONS).valid).toBe(true);
      }
      const { standings, scores, outcome } = duelResult(duel);
      expect(standings.map((s) => s.side).sort()).toEqual(names.map((_, i) => i));
      const ranked = standings.filter((s) => s.rank !== null).map((s) => scores[s.side].strength.overall);
      expect(ranked).toEqual([...ranked].sort((a, b) => b - a));
      if (outcome.kind === "win") expect(standings[0]).toEqual({ side: outcome.winner, rank: 1 });
    }
    // Shared player pools must not starve a big field: nearly every XI still gets finished.
    expect(complete / (4 * n)).toBeGreaterThan(0.9);
  });

  it("blocks players held by any other team, and names who has them", () => {
    let duel = createDuel("d", 1, ["Asha", "Ben", "Cy"], NOW);
    duel = duelSelect(forceRoll(duel, 0, "rcb", 2016), findSeasonPlayer(idx, "V Kohli", "rcb", 2016), "top-order", NOW);
    duel = duelSelect(forceRoll(duel, 1, "mi", 2020), findSeasonPlayer(idx, "JJ Bumrah", "mi", 2020), "fast-1", NOW);
    expect(activeSide(duel)).toBe(2);
    const reason = (franchise: string, season: number, name: string) => {
      const id = findSeasonPlayer(idx, name, franchise, season).player.id;
      return duelEvaluate(forceRoll(duel, 2, franchise, season), idx.playerPool(franchise, season)!).find((e) => e.sp.player.id === id)!
        .unavailableText;
    };
    expect(reason("rcb", 2013, "V Kohli")).toContain("Asha");
    expect(reason("mi", 2019, "JJ Bumrah")).toContain("Ben");
  });

  it("ranks unfinished XIs last, and shares a rank between level teams", () => {
    const base = playOut(5, ["Asha", "Ben", "Cy"]);
    const xi = base.sides.map((s) => s.draft).find((d) => d.status === "complete")!;
    const withDrafts = (...drafts: DraftSession[]): DuelSession => ({
      ...base,
      sides: base.sides.map((s, i) => ({ ...s, draft: drafts[i] })),
    });
    const short: DraftSession = { ...xi, status: "exhausted", selections: xi.selections.slice(0, 9) };

    const draw = duelResult(withDrafts(short, xi, xi));
    expect(draw.outcome).toEqual({ kind: "draw", sides: [1, 2] });
    expect(draw.standings).toEqual([{ side: 1, rank: 1 }, { side: 2, rank: 1 }, { side: 0, rank: null }]);
    expect(duelResult(withDrafts(short, short, xi)).outcome).toEqual({ kind: "win", winner: 2, by: "forfeit" });
    expect(duelResult(withDrafts(short, short, short)).outcome).toEqual({ kind: "no-result" });
  });

  it("is reproducible from its seed", () => {
    const a = playOut(99);
    const b = playOut(99);
    expect(a.sides.map((s) => s.draft.selections.map((x) => x.player.key))).toEqual(
      b.sides.map((s) => s.draft.selections.map((x) => x.player.key)),
    );
  });

  it("gives the remaining side every turn once the other has finished", () => {
    let duel = createDuel("d", 3, ["Asha", "Ben"], NOW);
    const sides = [...duel.sides] as DuelSession["sides"];
    sides[0] = { ...sides[0], draft: { ...sides[0].draft, status: "exhausted" } };
    duel = { ...duel, sides, slot: 1 };
    expect(upcomingTurns(duel, 5)).toEqual([1, 1, 1, 1, 1]);
    // Ben's XI is complete, Asha ran out of rolls: Ben wins by forfeit.
    const complete = playOut(5).sides[0].draft;
    const finished: DuelSession = {
      ...duel,
      status: "finished",
      sides: [duel.sides[0], { ...duel.sides[1], draft: { ...complete, status: "complete" } }],
    };
    expect(duelResult(finished).outcome).toMatchObject({ kind: "win", winner: 1, by: "forfeit" });
  });

  it("only allows a skip when nothing is eligible", () => {
    let duel = createDuel("d", 4, ["Asha", "Ben"], NOW);
    duel = forceRoll(duel, 0, "mi", 2020);
    const entries = duelEvaluate(duel, idx.playerPool("mi", 2020)!);
    expect(duelCanSkip(duel, entries).ok).toBe(false);
  });
});
