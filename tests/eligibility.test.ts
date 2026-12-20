import { describe, expect, it } from "vitest";
import { eligiblePositionIds, roleProfile } from "@/domain/eligibility/eligibility";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { findSeasonPlayer, loadIndex } from "./helpers";

const idx = loadIndex("historical");

describe("position eligibility (historical data)", () => {
  it("treats a regular No. 3 batter as top-order, not as a bowler", () => {
    const kohli = findSeasonPlayer(idx, "V Kohli", "rcb", 2016);
    const ids = eligiblePositionIds(kohli);
    expect(ids).toContain("top-order");
    expect(ids).not.toContain("fast-1");
    expect(ids).not.toContain("spinner");
    expect(ids).not.toContain("wicketkeeper");
  });

  it("treats a specialist fast bowler as pace/bowler only", () => {
    const bumrah = findSeasonPlayer(idx, "JJ Bumrah", "mi", 2024);
    const ids = eligiblePositionIds(bumrah);
    expect(ids).toEqual(expect.arrayContaining(["fast-1", "fast-2", "bowler"]));
    expect(ids).not.toContain("opener-1");
    expect(ids).not.toContain("spinner");
    expect(roleProfile(bumrah).primaryRole).toBe("Bowler");
  });

  it("treats a leg-spinner as a spinner and never as a fast bowler", () => {
    const rashid = findSeasonPlayer(idx, "Rashid Khan", "srh", 2018);
    const ids = eligiblePositionIds(rashid);
    expect(ids).toContain("spinner");
    expect(ids).not.toContain("fast-1");
  });

  it("recognises wicketkeepers from recorded stumpings", () => {
    const dhoni = findSeasonPlayer(idx, "MS Dhoni", "csk", 2011);
    expect(eligiblePositionIds(dhoni)).toContain("wicketkeeper");
  });

  it("opens only for players who actually opened", () => {
    const opener = findSeasonPlayer(idx, "DA Warner", "srh", 2016);
    expect(eligiblePositionIds(opener)).toContain("opener-1");
    const finisher = findSeasonPlayer(idx, "AD Russell", "kkr", 2019);
    expect(eligiblePositionIds(finisher)).not.toContain("opener-1");
    expect(eligiblePositionIds(finisher)).toContain("finisher");
  });

  it("never lets a bowler with unknown bowling type fill pace or spin slots", () => {
    for (const ps of idx.dataset.playerSeasons.slice(0, 1500)) {
      const sp = idx.playerPool(ps.franchiseId, ps.season)!.find((x) => x.player.id === ps.playerId)!;
      if (sp.player.bowlingType !== null) continue;
      const ids = eligiblePositionIds(sp);
      expect(ids).not.toContain("fast-1");
      expect(ids).not.toContain("spinner");
    }
  });

  it("rates elite seasons above ordinary ones (era-adjusted)", () => {
    const kohli = rateSeasonPlayer(findSeasonPlayer(idx, "V Kohli", "rcb", 2016));
    const bumrah = rateSeasonPlayer(findSeasonPlayer(idx, "JJ Bumrah", "mi", 2024));
    expect(kohli.batting).toBeGreaterThan(75);
    expect(bumrah.bowling!).toBeGreaterThan(70);
    expect(bumrah.batting).toBeLessThan(40);
  });
});
