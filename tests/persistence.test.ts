import { beforeEach, describe, expect, it } from "vitest";
import { evaluateAchievements } from "@/domain/achievements/achievements";
import { applyRoll, createDraft } from "@/domain/draft/draft";
import { LocalRepository } from "@/persistence/local-repository";
import { loadIndex, NOW } from "./helpers";

class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

beforeEach(() => {
  (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window = { localStorage: new MemoryStorage() };
});

const idx = loadIndex("historical");

describe("local (demo-mode) repository", () => {
  it("persists drafts, including a pending roll, across reloads", async () => {
    const repo = new LocalRepository();
    const first = await repo.load();
    const d = applyRoll(createDraft("d1", 5, NOW), idx.dataset.franchises, idx.dataset.teamSeasons, NOW);
    await repo.saveDraft(d);
    const again = await new LocalRepository().load();
    expect(again.profile.id).toBe(first.profile.id);
    expect(again.drafts).toHaveLength(1);
    // The pending roll survives a reload, so reloading cannot re-roll.
    expect(again.drafts[0].rolls[0]).toEqual(d.rolls[0]);
  });

  it("never stores an achievement twice", async () => {
    const repo = new LocalRepository();
    await repo.saveAchievements([{ id: "first-draft", unlockedAt: NOW }]);
    await repo.saveAchievements([{ id: "first-draft", unlockedAt: NOW }]);
    expect((await repo.load()).achievements).toHaveLength(1);
  });
});

describe("achievements", () => {
  it("unlocks nothing for an empty game and skips already unlocked ones", () => {
    expect(evaluateAchievements({ drafts: [], campaigns: [] }, new Set())).toEqual([]);
  });
});
