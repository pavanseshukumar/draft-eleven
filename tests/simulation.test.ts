import { describe, expect, it } from "vitest";
import { campaignRecord, createCampaign, generateOpponents, playNextMatch, simulateFixture } from "@/domain/campaign/campaign";
import { RULES } from "@/domain/config/game-config";
import { applyRoll, canRoll, createDraft, evaluatePool, pendingRoll, selectPlayer, skipRoll } from "@/domain/draft/draft";
import { orderByHistory, toSimTeam } from "@/domain/simulation/build";
import { planBowling, simulateMatch } from "@/domain/simulation/engine";
import { createRng } from "@/domain/rng";
import { loadIndex, NOW } from "./helpers";

const idx = loadIndex("historical");
const opponents = idx.allOpponents();

function completeDraft(seed: number) {
  let d = createDraft("d", seed, NOW);
  while (canRoll(d).ok) {
    d = applyRoll(d, idx.dataset.franchises, idx.dataset.teamSeasons, NOW);
    const r = pendingRoll(d)!;
    const entries = evaluatePool(d, idx.playerPool(r.franchiseId, r.season)!);
    // Greedy: best available by matches played.
    const pick = entries.filter((e) => e.available).sort((a, b) => b.sp.season.matches - a.sp.season.matches)[0];
    d = pick ? selectPlayer(d, pick.sp, pick.openEligible[0].id, NOW) : skipRoll(d, entries, NOW);
  }
  return d;
}

describe("match simulation", () => {
  const a = opponents[10];
  const b = opponents[40];
  const setup = (seed: number) => ({
    seed,
    pitch: "balanced" as const,
    venue: "home" as const,
    reference: idx.reference,
    teamA: toSimTeam(a.name, a.short, a.color, a.players),
    teamB: toSimTeam(b.name, b.short, b.color, b.players),
  });

  it("is fully reproducible from its seed", () => {
    expect(simulateMatch(setup(123))).toEqual(simulateMatch(setup(123)));
    expect(simulateMatch(setup(123))).not.toEqual(simulateMatch(setup(124)));
  });

  it("produces internally consistent scorecards", () => {
    for (let s = 0; s < 50; s++) {
      const r = simulateMatch(setup(s));
      for (const inn of r.innings) {
        const batRuns = inn.batting.reduce((x, c) => x + c.runs, 0);
        const ex = inn.extras.wides + inn.extras.noballs + inn.extras.byes + inn.extras.legbyes;
        expect(batRuns + ex).toBe(inn.runs);
        expect(inn.bowling.reduce((x, c) => x + c.balls, 0)).toBe(inn.balls);
        expect(inn.balls).toBeLessThanOrEqual(120);
        expect(inn.wickets).toBeLessThanOrEqual(10);
        expect(inn.batting.filter((c) => c.dismissal).length).toBe(inn.wickets);
        expect(inn.fallOfWickets.length).toBe(inn.wickets);
        for (const bw of inn.bowling) expect(bw.balls).toBeLessThanOrEqual(24);
        expect(inn.overRuns.reduce((x, y) => x + y, 0)).toBe(inn.runs);
      }
      const [i1, i2] = r.innings;
      if (i2.runs > i1.runs) expect(r.winner).toBe(i2.battingSide);
      if (i2.runs < i1.runs) expect(r.winner).toBe(i1.battingSide);
    }
  });

  it("bowling plans respect quotas and never give consecutive overs", () => {
    for (const o of opponents.slice(0, 60)) {
      const team = toSimTeam(o.name, o.short, o.color, orderByHistory(o.players));
      const plan = planBowling(team, createRng(9));
      expect(plan).toHaveLength(20);
      for (let i = 1; i < 20; i++) expect(plan[i].id).not.toBe(plan[i - 1].id);
      const counts = new Map<string, number>();
      for (const p of plan) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
      for (const c of counts.values()) expect(c).toBeLessThanOrEqual(4);
    }
  });

  it("produces realistic T20 totals on average", () => {
    let total = 0, wkts = 0, n = 0;
    for (let s = 0; s < 400; s++) {
      const x = opponents[(s * 7) % opponents.length];
      const y = opponents[(s * 13 + 5) % opponents.length];
      const r = simulateMatch({
        seed: s, pitch: "balanced", venue: "home", reference: idx.reference,
        teamA: toSimTeam(x.name, x.short, x.color, x.players),
        teamB: toSimTeam(y.name, y.short, y.color, y.players),
      });
      total += r.innings[0].runs;
      wkts += r.innings[0].wickets;
      n++;
    }
    const avg = total / n;
    // Reference league averages ~8.5 runs per over across 2008–2026.
    expect(avg).toBeGreaterThan(150);
    expect(avg).toBeLessThan(190);
    expect(wkts / n).toBeGreaterThan(5);
    expect(wkts / n).toBeLessThan(8.5);
  });

  it("stronger teams win more often, but not always", () => {
    const sorted = [...opponents].sort((p, q) => q.strength.overall - p.strength.overall);
    const strong = sorted.slice(0, 10);
    const weak = sorted.slice(-10);
    let wins = 0, games = 0;
    for (let s = 0; s < 200; s++) {
      const x = strong[s % 10], y = weak[(s * 3) % 10];
      const r = simulateMatch({
        seed: 1000 + s, pitch: "balanced", venue: s % 2 ? "home" : "away", reference: idx.reference,
        teamA: toSimTeam(x.name, x.short, x.color, x.players),
        teamB: toSimTeam(y.name, y.short, y.color, y.players),
      });
      if (r.winner === "A") wins++;
      games++;
    }
    expect(wins / games).toBeGreaterThan(0.6);
    expect(wins / games).toBeLessThan(0.97);
  });
});

describe("campaign", () => {
  it("generates 14 distinct opponents of rising difficulty", () => {
    const list = generateOpponents(opponents, 99);
    expect(list).toHaveLength(RULES.campaignMatches);
    expect(new Set(list.map((o) => `${o.franchiseId}:${o.season}`)).size).toBe(RULES.campaignMatches);
    const firstHalf = list.slice(0, 5).reduce((s, o) => s + o.strength.overall, 0) / 5;
    const lastFour = list.slice(-4).reduce((s, o) => s + o.strength.overall, 0) / 4;
    expect(lastFour).toBeGreaterThan(firstHalf);
  });

  it("requires a complete, valid XI and ends at the first loss", () => {
    const incomplete = createDraft("x", 1, NOW);
    expect(() =>
      createCampaign({ id: "c", draft: incomplete, teamName: "XI", opponents: generateOpponents(opponents, 1), reference: idx.reference, seed: 1, now: NOW }),
    ).toThrow(/Complete all 11/);

    let draft = completeDraft(3);
    for (let s = 4; draft.status !== "complete"; s++) draft = completeDraft(s);
    let c = createCampaign({ id: "c", draft, teamName: "My XI", opponents: generateOpponents(opponents, 5), reference: idx.reference, seed: 5, now: NOW });
    while (c.status === "in-progress") c = playNextMatch(c, NOW);
    const rec = campaignRecord(c);
    if (c.status === "perfect") expect(rec.wins).toBe(14);
    else {
      expect(rec.losses).toBe(1);
      expect(c.fixtures.filter((f) => f.status === "not-played").length).toBe(14 - rec.played);
    }
    // Replaying a stored fixture reproduces the stored result exactly.
    const played = c.fixtures.find((f) => f.result)!;
    expect(simulateFixture(c, played)).toEqual(played.result);
  });
});
