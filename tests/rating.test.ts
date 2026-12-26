import { describe, expect, it } from "vitest";
import { applyRoll, createDraft, evaluatePool, pendingRoll, selectPlayer, skipRoll } from "@/domain/draft/draft";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer, ratingImpact, ratingProgression, teamRating, teamStrength } from "@/domain/rating/rating";
import { createRng } from "@/domain/rng";
import { findSeasonPlayer, loadIndex, NOW } from "./helpers";

const idx = loadIndex("historical");
const squad = idx.playerPool("mi", 2020)!.slice(0, 11);

describe("team rating progression", () => {
  it("rates nobody as null and gives one step per pick", () => {
    expect(teamRating([])).toBeNull();
    const steps = ratingProgression(squad);
    expect(steps).toHaveLength(squad.length);
    expect(steps[0].delta).toBeNull();
  });

  it("each delta is the change from the previous rating, ending at the full-team rating", () => {
    const steps = ratingProgression(squad);
    for (let i = 1; i < steps.length; i++) expect(steps[i].delta).toBe(steps[i].rating - steps[i - 1].rating);
    expect(steps.at(-1)!.rating).toBe(teamRating(squad));
  });

  it("projects a pick's impact the same way the progression records it", () => {
    const team = squad.slice(0, 5);
    const impact = ratingImpact(team, squad[5]);
    expect(impact).toEqual({ before: teamRating(team), after: teamRating(squad.slice(0, 6)), delta: ratingProgression(squad.slice(0, 6))[5].delta });
  });

  it("never marks a team down for adding stars of different roles", () => {
    const stars = [
      findSeasonPlayer(idx, "JJ Bumrah", "mi", 2020),
      findSeasonPlayer(idx, "V Kohli", "rcb", 2016),
      findSeasonPlayer(idx, "DA Warner", "srh", 2016),
      findSeasonPlayer(idx, "Rashid Khan", "srh", 2018),
      findSeasonPlayer(idx, "YS Chahal", "rcb", 2016),
    ];
    for (const order of [stars, [...stars].reverse()])
      for (const step of ratingProgression(order).slice(1)) expect(step.delta).toBeGreaterThan(0);
  });

  it("never lets an above-average pick lower the rating, whatever was picked before", () => {
    const { franchises, teamSeasons } = idx.dataset;
    let checked = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const rng = createRng(seed);
      let d = createDraft("d", seed * 7919, NOW);
      while (d.status === "in-progress") {
        d = applyRoll(d, franchises, teamSeasons, NOW);
        const roll = pendingRoll(d)!;
        const entries = evaluatePool(d, idx.playerPool(roll.franchiseId, roll.season)!);
        const options = entries.filter((e) => e.available);
        if (!options.length) {
          d = skipRoll(d, entries, NOW);
          continue;
        }
        const team = d.selections.map((s) => s.player);
        if (team.length) {
          for (const { sp } of options) {
            if (rateSeasonPlayer(sp).overall < 50) continue;
            checked++;
            expect(ratingImpact(team, sp).delta, sp.key).toBeGreaterThanOrEqual(0);
          }
        }
        const pick = rng.pick(options);
        d = selectPlayer(d, pick.sp, rng.pick(pick.openEligible).id, NOW);
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it("uses no stand-ins for a complete XI", () => {
    const mean = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) / xs.length);
    const best = (xs: number[], n: number) => xs.sort((a, b) => b - a).slice(0, n);
    const ratings = squad.map(rateSeasonPlayer);
    const s = teamStrength(squad);
    expect(squad).toHaveLength(11);
    expect(s.batting).toBe(mean(best(ratings.map((r) => r.batting), 7)));
    expect(s.bowling).toBe(mean(best(ratings.map((r) => r.bowling ?? 0), 5)));
    expect(teamRating(squad)).toBe(displayRating(s.overall));
  });
});
