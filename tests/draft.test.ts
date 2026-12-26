import { describe, expect, it } from "vitest";
import { POSITIONS, RULES } from "@/domain/config/game-config";
import {
  applyRoll,
  canReroll,
  canRoll,
  createDraft,
  DraftRuleError,
  evaluatePool,
  pendingRoll,
  rerollRoll,
  rerollsRemaining,
  rollsRemaining,
  rollsUsed,
  selectPlayer,
  skipRoll,
  type DraftSession,
} from "@/domain/draft/draft";
import { validateTeam } from "@/domain/team/validation";
import { findSeasonPlayer, loadIndex, NOW } from "./helpers";

const idx = loadIndex("historical");
const { franchises, teamSeasons } = idx.dataset;

function roll(d: DraftSession) {
  return applyRoll(d, franchises, teamSeasons, NOW);
}

/** Force a roll for a specific team-season (test helper — bypasses randomness). */
function forceRoll(d: DraftSession, franchiseId: string, season: number): DraftSession {
  const ts = teamSeasons.find((t) => t.franchiseId === franchiseId && t.season === season)!;
  return {
    ...d,
    rolls: [...d.rolls, { index: d.rolls.length, franchiseId, season, teamName: ts.name, rolledAt: NOW, resolution: null }],
  };
}

/** Auto-drafts by taking the first available player into the first open eligible position. */
function autoDraft(seed: number): DraftSession {
  let d = createDraft("t", seed, NOW);
  while (canRoll(d).ok) {
    d = roll(d);
    const r = pendingRoll(d)!;
    const entries = evaluatePool(d, idx.playerPool(r.franchiseId, r.season)!);
    const pick = entries.find((e) => e.available);
    d = pick ? selectPlayer(d, pick.sp, pick.openEligible[0].id, NOW) : skipRoll(d, entries, NOW);
  }
  return d;
}

describe("draft roll", () => {
  it("generates only a franchise and a season that exist", () => {
    let d = createDraft("t", 42, NOW);
    for (let i = 0; i < 10; i++) {
      d = roll(d);
      const r = pendingRoll(d)!;
      expect(Object.keys(r).sort()).toEqual(["franchiseId", "index", "resolution", "rolledAt", "season", "teamName"]);
      expect(teamSeasons.some((t) => t.franchiseId === r.franchiseId && t.season === r.season)).toBe(true);
      d = skipRollForce(d);
    }
  });

  it("is reproducible from the draft seed", () => {
    const a = roll(createDraft("a", 7, NOW));
    const b = roll(createDraft("b", 7, NOW));
    expect(pendingRoll(a)).toMatchObject({ franchiseId: pendingRoll(b)!.franchiseId, season: pendingRoll(b)!.season });
  });

  it("refuses a second roll until the current one is resolved", () => {
    const d = roll(createDraft("t", 1, NOW));
    expect(canRoll(d).ok).toBe(false);
    expect(() => roll(d)).toThrow(DraftRuleError);
  });
});

function skipRollForce(d: DraftSession): DraftSession {
  const r = pendingRoll(d)!;
  return { ...d, rolls: d.rolls.map((x) => (x.index === r.index ? { ...x, resolution: { type: "skipped", reason: "test", at: NOW } } : x)) };
}

const reroll = (d: DraftSession) => rerollRoll(d, franchises, teamSeasons, NOW);

describe("rerolls", () => {
  it("swaps the pending roll without using up a draft opportunity", () => {
    const before = roll(createDraft("t", 3, NOW));
    const after = reroll(before);
    expect(after.rolls).toHaveLength(2);
    expect(after.rolls[0].resolution).toEqual({ type: "rerolled", at: NOW });
    expect(pendingRoll(after)!.index).toBe(1);
    expect(rollsUsed(after)).toBe(rollsUsed(before));
    expect(rollsRemaining(after)).toBe(rollsRemaining(before));
    expect(rerollsRemaining(after)).toBe(RULES.maxRerolls - 1);
  });

  it("allows two per draft, then refuses, even on a later roll", () => {
    let d = reroll(reroll(roll(createDraft("t", 3, NOW))));
    expect(rerollsRemaining(d)).toBe(0);
    expect(canReroll(d).ok).toBe(false);
    expect(() => reroll(d)).toThrow(/No rerolls left/);
    d = roll(skipRollForce(d));
    expect(() => reroll(d)).toThrow(/No rerolls left/);
  });

  it("needs a pending roll", () => {
    expect(() => reroll(createDraft("t", 3, NOW))).toThrow(DraftRuleError);
  });

  it("never brings back a team-season that was rerolled away", () => {
    // Two team-seasons only: the reroll must land on the other one.
    const two = teamSeasons.filter((t) => t.franchiseId === "mi").slice(0, 2);
    for (let seed = 1; seed <= 40; seed++) {
      const d = applyRoll(createDraft("t", seed, NOW), franchises, two, NOW);
      const next = rerollRoll(d, franchises, two, NOW);
      expect(pendingRoll(next)!.season).not.toBe(d.rolls[0].season);
    }
  });

  it("works on the last draft opportunity, and the draft then ends after 25 counted rolls", () => {
    let d = createDraft("t", 5, NOW);
    for (let i = 0; i < RULES.maxRolls - 1; i++) d = skipRollForce(roll(d));
    d = reroll(reroll(roll(d)));
    expect(d.status).toBe("in-progress");
    expect(rollsRemaining(d)).toBe(0);
    expect(d.rolls).toHaveLength(RULES.maxRolls + RULES.maxRerolls);
    d = skipRoll(d, [], NOW);
    expect(d.status).toBe("exhausted");
  });
});

describe("player selection rules", () => {
  it("rejects a player from a different team or season than the roll", () => {
    const d = forceRoll(createDraft("t", 1, NOW), "mi", 2020);
    const kohli = findSeasonPlayer(idx, "V Kohli", "rcb", 2016);
    expect(() => selectPlayer(d, kohli, "top-order", NOW)).toThrow(/Players must come from/);
  });

  it("rejects a position the player is not eligible for", () => {
    const d = forceRoll(createDraft("t", 1, NOW), "mi", 2024);
    const bumrah = findSeasonPlayer(idx, "JJ Bumrah", "mi", 2024);
    expect(() => selectPlayer(d, bumrah, "opener-1", NOW)).toThrow(/Not eligible/);
  });

  it("rejects a filled position and marks players unavailable when their only slots are filled", () => {
    let d = forceRoll(createDraft("t", 1, NOW), "rcb", 2016);
    const kohli = findSeasonPlayer(idx, "V Kohli", "rcb", 2016);
    d = selectPlayer(d, kohli, "opener-1", NOW);
    d = forceRoll(d, "srh", 2016);
    const warner = findSeasonPlayer(idx, "DA Warner", "srh", 2016);
    d = selectPlayer(d, warner, "opener-2", NOW);
    d = forceRoll(d, "csk", 2018);
    const watson = findSeasonPlayer(idx, "SR Watson", "csk", 2018);
    expect(() => selectPlayer(d, watson, "opener-1", NOW)).toThrow(/already filled/);
  });

  it("rejects the same player twice, even from a different season", () => {
    let d = forceRoll(createDraft("t", 1, NOW), "rcb", 2016);
    d = selectPlayer(d, findSeasonPlayer(idx, "V Kohli", "rcb", 2016), "top-order", NOW);
    d = forceRoll(d, "rcb", 2013);
    const again = findSeasonPlayer(idx, "V Kohli", "rcb", 2013);
    const entry = evaluatePool(d, idx.playerPool("rcb", 2013)!).find((e) => e.sp.key === again.key)!;
    expect(entry.available).toBe(false);
    expect(entry.unavailableReason).toBe("already-selected");
    expect(() => selectPlayer(d, again, "opener-1", NOW)).toThrow(/already in your XI/);
  });

  it("enforces the overseas limit", () => {
    let d = createDraft("t", 1, NOW);
    const overseas = idx.dataset.playerSeasons
      .map((ps) => idx.playerPool(ps.franchiseId, ps.season)!.find((x) => x.player.id === ps.playerId)!)
      .filter((sp) => sp.player.overseas === "overseas");
    const seen = new Set<string>();
    let added = 0;
    for (const sp of overseas) {
      if (added === RULES.maxOverseas + 1) break;
      if (seen.has(sp.player.id)) continue;
      d = forceRoll(d, sp.season.franchiseId, sp.season.season);
      const entry = evaluatePool(d, [sp])[0];
      if (!entry.openEligible.length) {
        d = skipRollForce(d);
        continue;
      }
      seen.add(sp.player.id);
      if (added < RULES.maxOverseas) {
        d = selectPlayer(d, sp, entry.openEligible[0].id, NOW);
      } else {
        expect(entry.unavailableReason).toBe("overseas-limit");
        expect(() => selectPlayer(d, sp, entry.openEligible[0].id, NOW)).toThrow(/Overseas limit/);
      }
      added++;
    }
    expect(added).toBe(RULES.maxOverseas + 1);
  });

  it("only allows skipping when no eligible player is available", () => {
    const d = forceRoll(createDraft("t", 1, NOW), "mi", 2020);
    const entries = evaluatePool(d, idx.playerPool("mi", 2020)!);
    expect(entries.some((e) => e.available)).toBe(true);
    expect(() => skipRoll(d, entries, NOW)).toThrow(/must be used/);
  });
});

describe("full drafts", () => {
  it("auto-drafted XIs complete and pass validation", () => {
    let completed = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const d = autoDraft(seed);
      const positions = new Set(d.selections.map((s) => s.positionId));
      expect(positions.size).toBe(d.selections.length);
      expect(new Set(d.selections.map((s) => s.player.player.id)).size).toBe(d.selections.length);
      expect(d.rolls.length).toBeLessThanOrEqual(RULES.maxRolls);
      if (d.status === "complete") {
        completed++;
        expect(validateTeam(d.selections).valid).toBe(true);
        expect(d.selections.length).toBe(POSITIONS.length);
      } else {
        expect(d.status).toBe("exhausted");
      }
    }
    expect(completed).toBeGreaterThan(20);
  });
});

export { autoDraft };
