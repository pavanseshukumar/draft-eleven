"use client";

import { Globe2, Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/field";
import { ROW } from "@/components/ui/row";
import { formatOf } from "@/domain/config/formats";
import type { PoolEntry } from "@/domain/draft/draft";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName, type SeasonPlayer } from "@/domain/types";
import { playerLine, roleLabel, tileName } from "@/lib/player-line";
import { cn } from "@/lib/utils";

const ROLES = { all: "All", Batter: "Batters", "Wicketkeeper-Batter": "Keepers", "All-rounder": "All-rounders", Bowler: "Bowlers" } as const;
const TILES = "grid grid-cols-2 gap-1.5 pt-2 sm:grid-cols-3 lg:grid-cols-4";
type RoleFilter = keyof typeof ROLES;

/** Shown only where a rule limits overseas players. */
export const OverseasMark = ({ sp }: { sp: SeasonPlayer }) =>
  formatOf(sp).maxOverseas !== null && sp.player.overseas === "overseas" ? (
    <>
      <Globe2 className="mb-0.5 ml-1.5 inline size-4 shrink-0 text-quiet" aria-hidden="true" />
      <span className="sr-only"> (overseas)</span>
    </>
  ) : null;

/** Everyone in the roll. Those who fit come first; tapping one asks where they should play. */
export function PlayerList({ entries, hideRatings, onOpen }: { entries: PoolEntry[]; hideRatings: boolean; onOpen: (e: PoolEntry) => void }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [showRest, setShowRest] = useState(false);
  const section = useRef<HTMLElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  /** The controls stay on screen, so a new filter starts its list from the top. */
  const toTop = () => {
    const past = section.current!.getBoundingClientRect().top - parseFloat(getComputedStyle(controls.current!).top);
    if (past < 0) window.scrollBy({ top: past });
  };

  // Rating order would give hidden ratings away.
  const sorted = useMemo(() => {
    const value = (e: PoolEntry) => (hideRatings ? e.sp.season.matches : rateSeasonPlayer(e.sp).overall);
    return entries.toSorted((a, b) => value(b) - value(a));
  }, [entries, hideRatings]);

  const needle = query.trim().toLowerCase();
  const shown = sorted.filter(
    (e) => (role === "all" || e.profile.primaryRole === role) && (!needle || `${displayName(e.sp.player)} ${e.sp.player.name}`.toLowerCase().includes(needle)),
  );
  const fit = shown.filter((e) => e.available);
  const rest = shown.filter((e) => !e.available);
  const tile = (e: PoolEntry, i: number) => {
    const { value, unit } = playerLine(e.sp);
    return (
      // The players are dealt out when a roll lands. Filtering shows them at once.
      <li key={e.sp.key} className="animate-in duration-200 fade-in-0 fill-mode-backwards slide-in-from-bottom-3" style={role === "all" && !needle ? { animationDelay: `${Math.min(i, 14) * 18}ms` } : undefined}>
        <button
          type="button"
          className={cn("flex h-full min-h-19 w-full flex-col justify-center rounded-2xl bg-mist px-3 py-2 text-left transition-colors duration-150 hover:bg-tint active:bg-tint", !e.available && "[&>*]:opacity-70")}
          onClick={() => onOpen(e)}
        >
          <span className="flex w-full items-center font-semibold">
            <span className="truncate">{tileName(displayName(e.sp.player), e.sp.player.overseas === "overseas" ? 12 : 15)}</span>
            <OverseasMark sp={e.sp} />
          </span>
          <span className="text-xs">{roleLabel(e.sp)}</span>
          <span className="text-xs text-quiet">{e.available ? <><span className="font-semibold text-ink">{value}</span> {unit}</> : e.unavailableText}</span>
        </button>
      </li>
    );
  };

  return (
    <section ref={section} aria-label="Players">
      <div ref={controls} className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 -mx-6 border-b border-line bg-white px-6">
        <div className="-mx-6 flex gap-1.5 overflow-x-auto px-6 py-2 [scrollbar-width:none]" role="group" aria-label="Show">
          {(Object.keys(ROLES) as RoleFilter[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={role === r}
              onClick={() => {
                setRole(r);
                toTop();
              }}
              className="h-11 shrink-0 rounded-full bg-mist px-4 text-sm font-medium transition-colors duration-150 hover:bg-tint aria-pressed:bg-ink aria-pressed:text-white"
            >
              {ROLES[r]}
            </button>
          ))}
        </div>
        {entries.length > 30 && (
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-quiet" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                toTop();
              }}
              placeholder="Find a player"
              aria-label="Find a player"
              autoComplete="off"
              className="pl-12"
            />
          </div>
        )}
      </div>
      {fit.length > 0 ? (
        <ul className={TILES}>{fit.map(tile)}</ul>
      ) : (
        <p className={cn(ROW, "text-quiet")}>{entries.some((e) => e.available) ? "Nobody here matches." : "Nobody in this roll fits your open places."}</p>
      )}
      {rest.length > 0 && (
        <>
          <button type="button" className="link min-h-11 text-sm text-quiet" aria-expanded={showRest} onClick={() => setShowRest(!showRest)}>
            {showRest ? "Hide the players who don't fit" : `Show ${rest.length} who ${rest.length === 1 ? "doesn't" : "don't"} fit`}
          </button>
          {showRest && <ul className={TILES}>{rest.map(tile)}</ul>}
        </>
      )}
    </section>
  );
}
