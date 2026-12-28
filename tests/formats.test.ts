import { describe, expect, it } from "vitest";
import { FORMAT_IDS, FORMATS, formatOf, isFormat } from "@/domain/config/formats";
import { POSITIONS } from "@/domain/config/game-config";
import {
  applyRoll,
  createDraft,
  evaluatePool,
  pendingRoll,
  rerollRoll,
  selectPlayer,
  skipRoll,
  type DraftSession,
} from "@/domain/draft/draft";
import { createDuel, duelEvaluate, duelRoll, duelSelect, duelSkip, pendingRollFor } from "@/domain/duel/duel";
import { eligibilityMatrix, eligiblePositionIds } from "@/domain/eligibility/eligibility";
import { rateSeasonPlayer, ratingImpact } from "@/domain/rating/rating";
import { createRng } from "@/domain/rng";
import { validateTeam } from "@/domain/team/validation";
import { CAREER_SEASON, recordedPart, recordLabel, rollLabel, type SeasonPlayer } from "@/domain/types";
import { findSeasonPlayer, loadIndex, NOW } from "./helpers";

const INTERNATIONAL = ["odi", "test", "t20"] as const;
type International = (typeof INTERNATIONAL)[number];

const find = (f: International, name: string, country: string) => findSeasonPlayer(loadIndex(f), name, `${f}-${country}`, CAREER_SEASON);

/** Drafts to the end, taking a random available player each time. */
function playOut(f: International, seed: number, onOptions?: (d: DraftSession, options: SeasonPlayer[]) => void): DraftSession {
  const idx = loadIndex(f);
  const { franchises, teamSeasons } = idx.dataset;
  const rng = createRng(seed);
  let d = createDraft("d", seed * 7919, NOW, { format: f });
  while (d.status === "in-progress") {
    d = applyRoll(d, franchises, teamSeasons, NOW);
    const roll = pendingRoll(d)!;
    const entries = evaluatePool(d, idx.playerPool(roll.franchiseId, roll.season)!);
    const options = entries.filter((e) => e.available);
    if (!options.length) {
      d = skipRoll(d, entries, NOW);
      continue;
    }
    onOptions?.(d, options.map((o) => o.sp));
    const pick = rng.pick(options);
    d = selectPlayer(d, pick.sp, rng.pick(pick.openEligible).id, NOW);
  }
  return d;
}

describe("formats", () => {
  it("treats games saved before formats existed as IPL", () => {
    expect(formatOf({}).id).toBe("ipl");
    expect(formatOf(null).id).toBe("ipl");
    expect(createDraft("d", 1, NOW).format).toBe("ipl");
    expect(FORMAT_IDS).toEqual(["ipl", "odi", "test", "t20"]);
    expect(isFormat("toString")).toBe(false);
  });

  it("keeps the team name and format on the draft", () => {
    expect(createDraft("d", 1, NOW, { format: "odi", name: "Thunder" })).toMatchObject({ format: "odi", name: "Thunder" });
    expect(createDraft("d", 1, NOW, { format: "odi", name: "" })).not.toHaveProperty("name");
  });

  it("labels rolls and records with a year only when there is one", () => {
    expect(rollLabel({ teamName: "Mumbai Indians", season: 2020 })).toBe("Mumbai Indians 2020");
    expect(rollLabel({ teamName: "India", season: CAREER_SEASON })).toBe("India");
    expect(recordLabel(find("odi", "V Kohli", "ind").season)).toMatch(/^India 2008–20\d\d$/);
  });
});

describe.each(INTERNATIONAL)("%s dataset", (f) => {
  const idx = loadIndex(f);

  it("can fill every position from every country", () => {
    expect(idx.dataset.teamSeasons.length).toBe(f === "test" ? 10 : 11);
    for (const t of idx.dataset.teamSeasons) {
      const ids = idx.playerPool(t.franchiseId, t.season)!.flatMap((sp) => eligiblePositionIds(sp));
      for (const p of POSITIONS) expect(ids.filter((id) => id === p.id).length, `${t.name} ${p.id}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("completes valid XIs, with at most three players from one country", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const d = playOut(f, seed);
      expect(d.status).toBe("complete");
      const v = validateTeam(d.selections);
      expect(v.valid, JSON.stringify(v.checks.filter((c) => !c.ok))).toBe(true);
      expect(v.checks.map((c) => c.id)).toContain("per-team");
      expect(v.checks.map((c) => c.id)).not.toContain("overseas");
      expect(d.rolls.every((r) => r.season === CAREER_SEASON && r.franchiseId.startsWith(`${f}-`))).toBe(true);
    }
  });

  it("never lets an above-average pick lower the team rating", () => {
    let checked = 0;
    for (let seed = 1; seed <= 6; seed++)
      playOut(f, seed, (d, options) => {
        const team = d.selections.map((s) => s.player);
        if (!team.length) return;
        for (const sp of options) {
          if (rateSeasonPlayer(sp).overall < 50) continue;
          checked++;
          expect(ratingImpact(team, sp).delta, sp.key).toBeGreaterThanOrEqual(0);
        }
      });
    expect(checked).toBeGreaterThan(200);
  });

  it("fills six XIs from one shared pool", () => {
    let duel = createDuel("d", 11, ["A", "B", "C", "D", "E", "F"], NOW, { format: f });
    expect(duel.sides.every((s) => s.draft.format === f)).toBe(true);
    for (let guard = 0; duel.status === "in-progress" && guard < 200; guard++) {
      duel = duelRoll(duel, idx.dataset.franchises, idx.dataset.teamSeasons, NOW);
      const roll = pendingRollFor(duel)!;
      const entries = duelEvaluate(duel, idx.playerPool(roll.franchiseId, roll.season)!);
      const best = entries.filter((e) => e.available).sort((a, b) => rateSeasonPlayer(b.sp).overall - rateSeasonPlayer(a.sp).overall)[0];
      duel = best ? duelSelect(duel, best.sp, best.openEligible[0].id, NOW) : duelSkip(duel, entries, NOW);
    }
    expect(duel.sides.map((s) => s.draft.status)).toEqual(Array(6).fill("complete"));
    const ids = duel.sides.flatMap((s) => s.draft.selections.map((x) => x.player.player.id));
    expect(new Set(ids).size).toBe(66);
  });
});

describe("country limit", () => {
  const { franchises, teamSeasons } = loadIndex("odi").dataset;
  const force = (d: DraftSession, id: string): DraftSession => ({
    ...d,
    rolls: [...d.rolls, { index: d.rolls.length, franchiseId: id, season: 0, teamName: "India", rolledAt: NOW, resolution: null }],
  });
  let three = createDraft("d", 1, NOW, { format: "odi" });
  for (const [name, pos] of [["V Kohli", "top-order"], ["JJ Bumrah", "fast-1"], ["RA Jadeja", "spinner"]])
    three = selectPlayer(force(three, "odi-ind"), find("odi", name, "ind"), pos, NOW);

  it("refuses a fourth player from the same country", () => {
    const d = force(three, "odi-ind");
    const rohit = find("odi", "RG Sharma", "ind");
    expect(evaluatePool(d, [rohit])[0].unavailableReason).toBe("team-limit");
    expect(() => selectPlayer(d, rohit, "opener-1", NOW)).toThrow(/Limit of 3 players from India/);
  });

  it("stops rolling a country that is full, on rolls and rerolls", () => {
    for (let seed = 1; seed <= 80; seed++) {
      let d = applyRoll({ ...three, seed }, franchises, teamSeasons, NOW);
      expect(pendingRoll(d)!.franchiseId).not.toBe("odi-ind");
      d = rerollRoll(d, franchises, teamSeasons, NOW);
      expect(pendingRoll(d)!.franchiseId).not.toBe("odi-ind");
    }
  });

  it("has no overseas limit", () => {
    expect(FORMATS.odi.maxOverseas).toBeNull();
    let d = createDraft("d", 1, NOW, { format: "test" });
    const { teamSeasons: teams } = loadIndex("test").dataset;
    let overseas = 0;
    for (const t of teams.filter((x) => x.franchiseId !== "test-ind")) {
      const rolled = force(d, t.franchiseId);
      const e = evaluatePool(rolled, loadIndex("test").playerPool(t.franchiseId, 0)!).find((x) => x.available)!;
      d = selectPlayer(rolled, e.sp, e.openEligible[0].id, NOW);
      overseas++;
    }
    expect(overseas).toBeGreaterThan(4);
  });
});

describe("international records", () => {
  it("counts each Test innings separately", () => {
    const { matches, bat, bowl } = recordedPart(find("test", "JM Anderson", "eng").season);
    expect(matches).toBeGreaterThan(150);
    expect(bowl.inns).toBeGreaterThan(matches * 1.5);
    expect(bowl.wkts).toBeGreaterThan(600);
    expect(bat.pos.reduce((s, n) => s + n, 0)).toBe(bat.inns);
    // The best innings figures, not the best match figures.
    expect(bowl.best).toBe("7/42");
  });

  it("rates careers sensibly in each format", () => {
    const r = (f: International, name: string, c: string) => rateSeasonPlayer(find(f, name, c));
    expect(r("test", "SPD Smith", "aus").batting).toBeGreaterThan(70);
    expect(r("test", "DW Steyn", "sa").bowling!).toBeGreaterThan(65);
    expect(r("odi", "V Kohli", "ind").batting).toBeGreaterThan(70);
    // Five good Tests are not worth more than a great career.
    expect(r("test", "D Padikkal", "ind").batting).toBeLessThan(r("test", "SPD Smith", "aus").batting);
  });

  it("explains eligibility by format, not by a season", () => {
    const reasons = eligibilityMatrix(find("test", "JM Anderson", "eng")).map((m) => m.reason).join(" ");
    expect(reasons).toContain("in Tests");
    expect(reasons).not.toMatch(/IPL|in 0\b/);
  });
});
