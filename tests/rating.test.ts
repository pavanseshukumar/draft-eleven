import { describe, expect, it } from "vitest";
import { ratingImpact, ratingProgression, teamRating } from "@/domain/rating/rating";
import { loadIndex } from "./helpers";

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
});
