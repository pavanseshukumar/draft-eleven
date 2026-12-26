"use client";

import { ChevronRight } from "lucide-react";
import { RatingDelta } from "@/components/shared/stat";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { PoolEntry } from "@/domain/draft/draft";
import { ratingImpact } from "@/domain/rating/rating";
import { displayName, type SeasonPlayer } from "@/domain/types";

/**
 * Shown only when a player fits more than one open position. Tapping a
 * position makes the pick straight away: there is no extra confirmation.
 */
export function PositionPicker({
  entry,
  team,
  busy,
  onPick,
  onCancel,
  hideRatings = false,
}: {
  entry: PoolEntry | null;
  team: SeasonPlayer[];
  busy: boolean;
  onPick: (entry: PoolEntry, positionId: string) => void;
  onCancel: () => void;
  hideRatings?: boolean;
}) {
  const impact = entry ? ratingImpact(team, entry.sp) : null;
  const reasonFor = (id: string) => entry?.matrix.find((m) => m.position.id === id)?.reason;
  return (
    <Sheet open={!!entry} onOpenChange={(o) => !o && !busy && onCancel()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {entry && impact && (
          <>
            <SheetHeader className="pr-12">
              <SheetTitle className="font-heading text-lg">Where does {displayName(entry.sp.player)} play?</SheetTitle>
              <SheetDescription className="flex flex-wrap items-baseline gap-x-1.5">
                <span>
                  {entry.sp.season.teamName} {entry.sp.season.season}
                  {!hideRatings && " ·"}
                </span>
                {hideRatings ? null : impact.before === null ? (
                  <span>
                    Team rating starts at <span className="tnum font-semibold text-gold">{impact.after}</span>
                  </span>
                ) : (
                  <span className="flex items-baseline gap-1.5">
                    Team rating <span className="tnum">{impact.before} → <span className="font-semibold text-gold">{impact.after}</span></span>
                    <RatingDelta delta={impact.delta} />
                  </span>
                )}
              </SheetDescription>
            </SheetHeader>
            <ul className="space-y-2 px-4">
              {entry.openEligible.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onPick(entry, p.id)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-left transition-colors hover:border-gold/60 active:bg-gold/10 disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-heading font-bold">{p.label}</span>
                      <span className="block text-xs text-muted-foreground">{reasonFor(p.id)}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-gold" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <p className="px-4 pt-3 text-xs text-muted-foreground">Tap a position to pick. Picks are final.</p>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
