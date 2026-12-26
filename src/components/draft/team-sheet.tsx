"use client";

import { useState } from "react";
import { RatingDelta } from "@/components/shared/stat";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { POSITIONS } from "@/domain/config/game-config";
import type { DraftSession, PoolEntry } from "@/domain/draft/draft";
import { ratingProgression } from "@/domain/rating/rating";
import { cn } from "@/lib/utils";
import { PositionsPanel } from "./positions-panel";

export interface TeamView {
  key: string;
  name: string;
  /** Heading for the XI; defaults to "<name>'s XI". */
  title?: string;
  draft: DraftSession;
  /** Open positions are highlighted against the current roll when given. */
  entries: PoolEntry[] | null;
  /** Tailwind classes for this team's accent (text and dot colour). */
  tone?: { text: string; dot: string; ring: string };
  extra?: React.ReactNode;
}

export const latestRating = (d: DraftSession) => ratingProgression(d.selections.map((s) => s.player)).at(-1) ?? null;

/** A bottom sheet with one or more XIs. With several teams, a switch at the top flips between them. */
export function TeamSheet({
  open,
  onOpenChange,
  teams,
  initialKey,
  hideRatings = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teams: TeamView[];
  initialKey?: string;
  hideRatings?: boolean;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[88dvh] w-full max-w-lg gap-0 overflow-y-auto rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {/* Re-mounted on every open so the switch starts on the team that is picking. */}
        {open && <TeamSheetBody teams={teams} initialKey={initialKey} hideRatings={hideRatings} />}
      </SheetContent>
    </Sheet>
  );
}

function TeamSheetBody({ teams, initialKey, hideRatings }: { teams: TeamView[]; initialKey?: string; hideRatings: boolean }) {
  const [key, setKey] = useState(initialKey ?? teams[0].key);
  const team = teams.find((t) => t.key === key) ?? teams[0];
  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle className="font-heading text-lg">{teams.length > 1 ? "Teams" : (team.title ?? `${team.name}'s XI`)}</SheetTitle>
        <SheetDescription>
          {hideRatings
            ? "Every pick so far. Ratings are revealed when the draft ends."
            : "Every pick so far, and how it moved the team rating."}
        </SheetDescription>
      </SheetHeader>
      {teams.length > 1 && (
        <div role="tablist" aria-label="Choose a team" className={cn("mx-4 mb-3 grid gap-1 rounded-lg bg-muted p-1", teams.length === 2 || teams.length === 4 ? "grid-cols-2" : "grid-cols-3")}>
          {teams.map((t) => {
            const r = latestRating(t.draft);
            const active = t.key === team.key;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={active}
                onClick={() => setKey(t.key)}
                className={cn(
                  "flex min-h-12 min-w-0 flex-col items-start justify-center rounded-md px-3 py-1.5 text-left transition-colors",
                  active ? "bg-card shadow-sm ring-1 ring-border" : "text-muted-foreground",
                )}
              >
                <span className={cn("flex max-w-full items-center gap-1.5 truncate text-sm font-bold", active && t.tone?.text)}>
                  <span className={cn("size-2 shrink-0 rounded-full", t.tone?.dot ?? "bg-gold")} aria-hidden="true" />
                  <span className="truncate">{t.name}</span>
                </span>
                <span className="tnum text-xs">
                  {t.draft.selections.length}/{POSITIONS.length}
                  {!hideRatings && (
                    <>
                      {" "}· <span className={cn(teams.length > 2 && "sr-only")}>Rating </span>
                      {r ? r.rating : "—"}
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="space-y-4 px-4">
        <PositionsPanel
          draft={team.draft}
          entries={team.entries}
          hideRatings={hideRatings}
          className={cn(team.tone?.ring)}
          title={<span className={team.tone?.text}>{team.title ?? `${team.name}'s XI`}</span>}
        />
        {team.extra}
      </div>
    </>
  );
}

/** Fixed bar just above the phone's bottom navigation. Hidden from lg up, where the XI sits beside the pool. */
export function MobileTeamBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <>
      <div aria-hidden="true" className="h-16 lg:hidden" />
      <div
        className={cn(
          "fixed inset-x-0 bottom-[calc(var(--mobile-nav-h)+env(safe-area-inset-bottom))] z-30 border-t border-border bg-navy-raised/95 px-4 py-2 backdrop-blur lg:hidden",
          className,
        )}
      >
        <div className="mx-auto flex max-w-lg items-center gap-3">{children}</div>
      </div>
    </>
  );
}

export function RatingChip({ draft }: { draft: DraftSession }) {
  const r = latestRating(draft);
  return (
    <span className="tnum flex items-baseline gap-1.5">
      <span className="text-xs text-muted-foreground">Rating</span>
      <span className="font-heading text-lg font-extrabold text-gold">{r ? r.rating : "—"}</span>
      {r && <RatingDelta delta={r.delta} />}
    </span>
  );
}
