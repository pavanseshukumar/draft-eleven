"use client";

import { useGame } from "@/components/game/game-provider";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { ACHIEVEMENTS } from "@/domain/achievements/achievements";
import { AchievementBadge } from "./achievement-badge";

export function AchievementsView() {
  const game = useGame();
  if (!game.ready) return <PageSkeleton />;
  const unlocked = new Map(game.state!.achievements.map((a) => [a.id, a.unlockedAt]));
  return (
    <>
      <PageHeader
        eyebrow="Achievements"
        title="Honours board"
        description={`${unlocked.size} of ${ACHIEVEMENTS.length} unlocked. The Perfect 14 is the one that matters.`}
      />
      <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-gold" style={{ width: `${(unlocked.size / ACHIEVEMENTS.length) * 100}%` }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...ACHIEVEMENTS]
          .sort((a, b) => Number(unlocked.has(b.id)) - Number(unlocked.has(a.id)))
          .map((a) => (
            <AchievementBadge key={a.id} def={a} unlockedAt={unlocked.get(a.id)} />
          ))}
      </div>
    </>
  );
}
