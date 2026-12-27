"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { useId } from "react";
import { RatingDelta } from "@/components/shared/stat";
import { POSITIONS, REQUIREMENT_LABELS } from "@/domain/config/game-config";
import type { DraftSession, PoolEntry } from "@/domain/draft/draft";
import { ratingProgression } from "@/domain/rating/rating";
import { CAREER_SEASON, displayName, periodLabel } from "@/domain/types";
import { cn } from "@/lib/utils";

export function PositionsPanel({
  draft,
  entries,
  title = "Playing XI",
  className,
  hideRatings = false,
}: {
  draft: DraftSession;
  entries: PoolEntry[] | null;
  title?: React.ReactNode;
  className?: string;
  hideRatings?: boolean;
}) {
  const headingId = useId();
  const byPosition = new Map(draft.selections.map((s) => [s.positionId, s]));
  const filled = draft.selections.length;
  const steps = ratingProgression(draft.selections.map((s) => s.player));
  const stepByPosition = new Map(draft.selections.map((s, i) => [s.positionId, steps[i]]));
  const latest = steps.at(-1);
  return (
    <section aria-labelledby={headingId} className={cn("surface p-4", className)}>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id={headingId} className="font-heading text-sm font-bold">{title}</h2>
        <span className="tnum flex items-baseline gap-2 text-xs text-muted-foreground">
          <span>
            <span className="font-semibold text-foreground">{filled}</span> / {POSITIONS.length} filled
          </span>
          {latest && !hideRatings && (
            <span className="flex items-baseline gap-1">
              · Rating <span className="font-heading text-sm font-bold text-gold">{latest.rating}</span>
              <RatingDelta delta={latest.delta} />
            </span>
          )}
        </span>
      </div>
      <div className="mb-3 h-1 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-gold transition-all duration-500" style={{ width: `${(filled / POSITIONS.length) * 100}%` }} />
      </div>
      <ol className="space-y-1">
        {POSITIONS.map((pos) => {
          const sel = byPosition.get(pos.id);
          const candidates = entries?.filter((e) => e.available && e.openEligible.some((p) => p.id === pos.id)).length ?? 0;
          return (
            <li
              key={pos.id}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm",
                !sel && entries && candidates > 0 && "bg-gold/[0.07]",
              )}
            >
              {sel ? (
                <CheckCircle2 className="size-4 shrink-0 text-victory" aria-label="Filled" />
              ) : (
                <Circle className="size-4 shrink-0 text-muted-foreground/60" aria-label="Open" />
              )}
              <div className="min-w-0 flex-1">
                <div className={cn("truncate text-xs", sel ? "text-muted-foreground" : "font-medium")}>{pos.label}</div>
                {sel ? (
                  <div className="truncate text-sm font-semibold">
                    {displayName(sel.player.player)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {sel.player.season.season === CAREER_SEASON
                        ? sel.player.season.teamName
                        : `${sel.player.season.teamName.split(" ").map((w) => w[0]).join("")} ${periodLabel(sel.player.season)}`}
                    </span>
                  </div>
                ) : (
                  <div className="truncate text-[0.7rem] text-muted-foreground">{REQUIREMENT_LABELS[pos.requirement]}</div>
                )}
              </div>
              {sel && !hideRatings && <RatingDelta delta={stepByPosition.get(pos.id)?.delta ?? null} className="shrink-0" />}
              {!sel && entries && (
                <span
                  className={cn("tnum shrink-0 text-xs", candidates ? "font-semibold text-gold" : "text-muted-foreground/70")}
                  title="Eligible players in this roll"
                >
                  {candidates}
                  <span className="sr-only"> eligible in this roll</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
