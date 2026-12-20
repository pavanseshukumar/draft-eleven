import { Calendar, Crown, Flag, Flame, Globe2, Lock, Scale, Swords, Trophy, Users, Zap } from "lucide-react";
import type { AchievementDef } from "@/domain/achievements/achievements";
import { cn } from "@/lib/utils";

const ICONS = { flag: Flag, users: Users, trophy: Trophy, flame: Flame, zap: Zap, crown: Crown, globe: Globe2, scale: Scale, calendar: Calendar, swords: Swords };
const TIER = {
  bronze: "from-[#b07a4a]/25 text-[#d9a77a] border-[#b07a4a]/40",
  silver: "from-[#a3b2bb]/20 text-[#d4dde2] border-[#a3b2bb]/35",
  gold: "from-gold/25 text-gold border-gold/50",
};

export function AchievementBadge({ def, unlockedAt, compact = false }: { def: AchievementDef; unlockedAt?: string; compact?: boolean }) {
  const Icon = ICONS[def.icon];
  const unlocked = !!unlockedAt;
  return (
    <article
      className={cn("surface flex items-start gap-4 p-4 transition-colors", !unlocked && "opacity-55", compact && "p-3")}
      aria-label={`${def.title}: ${unlocked ? "unlocked" : "locked"}`}
    >
      <span
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-full border bg-gradient-to-b to-transparent",
          unlocked ? TIER[def.tier] : "border-border text-muted-foreground",
          compact && "size-10",
        )}
      >
        {unlocked ? <Icon className="size-5" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
      </span>
      <div className="min-w-0">
        <h3 className="font-heading text-sm font-bold">{def.title}</h3>
        <p className="text-xs text-muted-foreground">{def.description}</p>
        {unlocked && !compact && (
          <p className="mt-1 text-[0.7rem] text-gold/80">Unlocked {new Date(unlockedAt!).toLocaleDateString()}</p>
        )}
      </div>
    </article>
  );
}
