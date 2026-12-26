import { describe, expect, it } from "vitest";
import { displayRating, scaleRating } from "@/domain/rating/display";
import { ratingProgression, teamStrength } from "@/domain/rating/rating";
import { loadIndex } from "./helpers";

const ints = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe("rating display scale", () => {
  it("stays within 1–99, never reverses an order and passes missing ratings through", () => {
    const shown = ints(1, 99).map((x) => displayRating(x));
    expect(Math.min(...shown)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...shown)).toBe(99);
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThanOrEqual(shown[i - 1]);
    expect(displayRating(null)).toBeNull();
  });

  it("shows different team ratings as different numbers", () => {
    const shown = ints(1, 79).map((x) => displayRating(x));
    expect(new Set(shown).size).toBe(shown.length);
  });

  it("keeps tie-break averages apart at two decimals for any one-point gap in the total", () => {
    for (const sum of ints(11 * 20, 11 * 83)) {
      expect(Number(scaleRating((sum + 1) / 11).toFixed(2))).toBeGreaterThan(Number(scaleRating(sum / 11).toFixed(2)));
    }
  });

  it("puts an average side near 70 and an outstanding draft near 90", () => {
    // 53 is the median best XI over every real team-season; 70 is the best of 200 simulated drafts.
    expect(displayRating(53)).toBe(70);
    expect(displayRating(70)).toBe(89);
  });

  it("shows pick-by-pick changes that add up to the final rating", () => {
    const squad = loadIndex("historical").playerPool("rcb", 2016)!.slice(0, 11);
    const steps = ratingProgression(squad);
    const total = steps.reduce((sum, s) => sum + (s.delta ?? 0), steps[0].rating);
    expect(total).toBe(displayRating(teamStrength(squad).overall));
  });
});
