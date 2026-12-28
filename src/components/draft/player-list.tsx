"use client";

import { Globe2, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/field";
import { Chip, ROW, RowText, TAP_ROW } from "@/components/ui/row";
import { formatOf } from "@/domain/config/formats";
import type { PoolEntry } from "@/domain/draft/draft";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName, type SeasonPlayer } from "@/domain/types";
import { playerLine } from "@/lib/player-line";
import { cn } from "@/lib/utils";

const ROLES = { all: "All", Batter: "Batters", "Wicketkeeper-Batter": "Keepers", "All-rounder": "All-rounders", Bowler: "Bowlers" } as const;
type RoleFilter = keyof typeof ROLES;

/** Shown only where a rule limits overseas players. */
export const OverseasMark = ({ sp }: { sp: SeasonPlayer }) =>
  formatOf(sp).maxOverseas !== null && sp.player.overseas === "overseas" ? (
    <>
      <Globe2 className="mb-0.5 ml-1.5 inline size-4 text-quiet" aria-hidden="true" />
      <span className="sr-only"> (overseas)</span>
    </>
  ) : null;

/** Everyone in the roll. Those who fit come first; tapping one asks where they should play. */
export function PlayerList({ entries, hideRatings, onOpen }: { entries: PoolEntry[]; hideRatings: boolean; onOpen: (e: PoolEntry) => void }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [showRest, setShowRest] = useState(false);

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
  const row = (e: PoolEntry) => {
    const { value, unit, note } = playerLine(e.sp);
    return (
      <li key={e.sp.key}>
        <button type="button" className={cn(TAP_ROW, !e.available && "[&>*]:opacity-70")} onClick={() => onOpen(e)}>
          <RowText name={<>{displayName(e.sp.player)}<OverseasMark sp={e.sp} /></>} note={e.available ? note : (e.unavailableText ?? note)} />
          <Chip value={value} unit={unit} />
        </button>
      </li>
    );
  };

  return (
    <section aria-label="Players">
      <div className="-mx-6 flex gap-1.5 overflow-x-auto px-6 py-2 [scrollbar-width:none]" role="group" aria-label="Show">
        {(Object.keys(ROLES) as RoleFilter[]).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={role === r}
            onClick={() => setRole(r)}
            className="h-11 shrink-0 rounded-full bg-mist px-4 text-sm font-medium transition-colors duration-150 hover:bg-tint aria-pressed:bg-ink aria-pressed:text-white"
          >
            {ROLES[r]}
          </button>
        ))}
      </div>
      {entries.length > 30 && (
        <div className="relative my-2">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-quiet" aria-hidden="true" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a player" aria-label="Find a player" autoComplete="off" className="pl-12" />
        </div>
      )}
      {fit.length > 0 ? (
        <ul className="lg:grid lg:grid-cols-2 lg:gap-x-10">{fit.map(row)}</ul>
      ) : (
        <p className={cn(ROW, "text-quiet")}>{entries.some((e) => e.available) ? "Nobody here matches." : "Nobody in this roll fits your open places."}</p>
      )}
      {rest.length > 0 && (
        <>
          <button type="button" className="link min-h-11 text-sm text-quiet" aria-expanded={showRest} onClick={() => setShowRest(!showRest)}>
            {showRest ? "Hide the players who don't fit" : `Show ${rest.length} who ${rest.length === 1 ? "doesn't" : "don't"} fit`}
          </button>
          {showRest && <ul className="lg:grid lg:grid-cols-2 lg:gap-x-10">{rest.map(row)}</ul>}
        </>
      )}
    </section>
  );
}
