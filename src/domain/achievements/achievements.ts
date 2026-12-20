import { RULES } from "../config/game-config";
import { campaignRecord, type Campaign } from "../campaign/campaign";
import type { DraftSession } from "../draft/draft";
import { validateTeam } from "../team/validation";

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: "flag" | "users" | "trophy" | "flame" | "zap" | "crown" | "globe" | "scale" | "calendar" | "swords";
  tier: "bronze" | "silver" | "gold";
  check: (s: AchievementInput) => boolean;
}

export interface AchievementInput {
  drafts: DraftSession[];
  campaigns: Campaign[];
}

const bestStreak = (campaigns: Campaign[]) =>
  campaigns.reduce((m, c) => {
    let s = 0;
    let best = 0;
    for (const f of c.fixtures) {
      if (f.status === "won") best = Math.max(best, ++s);
      else if (f.status === "lost") s = 0;
    }
    return Math.max(m, best);
  }, 0);

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: "first-draft", title: "First Draft", tier: "bronze", icon: "flag",
    description: "Select your first player in a draft.",
    check: ({ drafts }) => drafts.some((d) => d.selections.length > 0),
  },
  {
    id: "complete-xi", title: "Complete XI", tier: "bronze", icon: "users",
    description: "Fill all eleven positions with a valid team.",
    check: ({ drafts }) => drafts.some((d) => d.status === "complete" && validateTeam(d.selections).valid),
  },
  {
    id: "first-victory", title: "First Victory", tier: "bronze", icon: "trophy",
    description: "Win a campaign match.",
    check: ({ campaigns }) => campaigns.some((c) => campaignRecord(c).wins > 0),
  },
  {
    id: "five-in-a-row", title: "Five in a Row", tier: "silver", icon: "flame",
    description: "Win five consecutive campaign matches.",
    check: ({ campaigns }) => bestStreak(campaigns) >= 5,
  },
  {
    id: "ten-in-a-row", title: "Ten in a Row", tier: "silver", icon: "zap",
    description: "Win ten consecutive campaign matches.",
    check: ({ campaigns }) => bestStreak(campaigns) >= 10,
  },
  {
    id: "perfect-14", title: "Perfect 14 Champion", tier: "gold", icon: "crown",
    description: `Win all ${RULES.campaignMatches} league matches in a single campaign.`,
    check: ({ campaigns }) => campaigns.some((c) => c.status === "perfect"),
  },
  {
    id: "overseas-master", title: "Overseas Master", tier: "silver", icon: "globe",
    description: `Complete a valid XI using the full quota of ${RULES.maxOverseas} overseas players.`,
    check: ({ drafts }) =>
      drafts.some((d) => {
        if (d.status !== "complete") return false;
        const v = validateTeam(d.selections);
        return v.valid && v.overseas === RULES.maxOverseas;
      }),
  },
  {
    id: "balanced-xi", title: "Balanced XI", tier: "silver", icon: "scale",
    description: "Complete a valid XI with at least six genuine bowling options.",
    check: ({ drafts }) =>
      drafts.some((d) => {
        if (d.status !== "complete") return false;
        const v = validateTeam(d.selections);
        return v.valid && v.bowlingOptions >= 6;
      }),
  },
  {
    id: "time-traveller", title: "Time Traveller", tier: "silver", icon: "calendar",
    description: "Complete an XI whose players span at least ten IPL seasons.",
    check: ({ drafts }) =>
      drafts.some((d) => {
        if (d.status !== "complete") return false;
        const years = d.selections.map((s) => s.player.season.season);
        return Math.max(...years) - Math.min(...years) >= 9;
      }),
  },
  {
    id: "giant-killer", title: "Giant Killer", tier: "silver", icon: "swords",
    description: "Beat a team-season that won at least ten matches in real life.",
    check: ({ campaigns }) =>
      campaigns.some((c) => c.fixtures.some((f) => f.status === "won" && f.opponent.record.wins >= 10)),
  },
];

export function evaluateAchievements(input: AchievementInput, already: Set<string>): string[] {
  return ACHIEVEMENTS.filter((a) => !already.has(a.id) && a.check(input)).map((a) => a.id);
}

export { bestStreak };
