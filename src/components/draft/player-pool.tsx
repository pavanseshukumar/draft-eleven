"use client";

import { Scale, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { PlayerCard } from "@/components/player/player-card";
import { PlayerDetailSheet } from "@/components/player/player-detail-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { PoolEntry } from "@/domain/draft/draft";
import { rateSeasonPlayer, ratingImpact } from "@/domain/rating/rating";
import { displayName, type SeasonPlayer } from "@/domain/types";
import { CompareDialog } from "./compare-dialog";

type RoleFilter = "all" | "bat" | "wk" | "ar" | "bowl";
type SortKey = "rating" | "matches" | "runs" | "wickets" | "sr" | "econ" | "avg";

const SORTS: Record<SortKey, { label: string; value: (e: PoolEntry) => number | null; dir: 1 | -1 }> = {
  rating: { label: "Rating", value: (e) => rateSeasonPlayer(e.sp).overall, dir: -1 },
  matches: { label: "Matches", value: (e) => e.sp.season.matches, dir: -1 },
  runs: { label: "Runs", value: (e) => e.sp.season.bat.runs, dir: -1 },
  wickets: { label: "Wickets", value: (e) => (e.sp.season.bowl.balls ? e.sp.season.bowl.wkts : null), dir: -1 },
  sr: { label: "Strike rate", value: (e) => e.sp.season.bat.sr, dir: -1 },
  avg: { label: "Batting average", value: (e) => e.sp.season.bat.avg, dir: -1 },
  econ: { label: "Economy", value: (e) => e.sp.season.bowl.econ, dir: 1 },
};

const ROLE_OK: Record<RoleFilter, (e: PoolEntry) => boolean> = {
  all: () => true,
  bat: (e) => e.profile.primaryRole === "Batter",
  wk: (e) => e.profile.primaryRole === "Wicketkeeper-Batter",
  ar: (e) => e.profile.primaryRole === "All-rounder",
  bowl: (e) => e.profile.primaryRole === "Bowler",
};

export function PlayerPool({
  entries,
  filledPositionIds,
  onSelect,
  team,
  hideRatings = false,
}: {
  entries: PoolEntry[];
  /** Players already in the XI, used to show how each pick would move the team rating. */
  team: SeasonPlayer[];
  filledPositionIds: Set<string>;
  onSelect: (e: PoolEntry) => void;
  /** Also drops the rating sort, which would give the order away. */
  hideRatings?: boolean;
}) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [sort, setSort] = useState<SortKey>(hideRatings ? "matches" : "rating");
  const [showUnavailable, setShowUnavailable] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [detail, setDetail] = useState<SeasonPlayer | null>(null);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const s = SORTS[sort];
    return entries
      .filter((e) => (showUnavailable ? true : e.available))
      .filter(ROLE_OK[role])
      .filter((e) => !needle || displayName(e.sp.player).toLowerCase().includes(needle) || e.sp.player.name.toLowerCase().includes(needle))
      .sort((a, b) => {
        if (a.available !== b.available) return a.available ? -1 : 1;
        const va = s.value(a);
        const vb = s.value(b);
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        return (va - vb) * s.dir;
      });
  }, [entries, q, role, sort, showUnavailable]);

  const impacts = useMemo(
    () => new Map(entries.filter((e) => e.available).map((e) => [e.sp.key, ratingImpact(team, e.sp).delta])),
    [entries, team],
  );

  const comparing = entries.filter((e) => compare.includes(e.sp.key));
  const toggleCompare = (key: string) =>
    setCompare((c) => (c.includes(key) ? c.filter((k) => k !== key) : c.length >= 3 ? [...c.slice(1), key] : [...c, key]));

  return (
    <section aria-labelledby="pool-h">
      <h2 id="pool-h" className="sr-only">Player pool</h2>
      <div className="mb-3 flex min-w-0 flex-col gap-2 sm:mb-4 sm:gap-3 xl:flex-row xl:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search players"
            aria-label="Search players"
            className="h-9 pl-9"
          />
        </div>
        <div className="-mx-4 flex min-w-0 items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          <ToggleGroup
            type="single"
            value={role}
            onValueChange={(v) => v && setRole(v as RoleFilter)}
            aria-label="Filter by role"
            variant="outline"
            size="sm"
            className="shrink-0"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="bat">Batters</ToggleGroupItem>
            <ToggleGroupItem value="wk">Keepers</ToggleGroupItem>
            <ToggleGroupItem value="ar">All-rounders</ToggleGroupItem>
            <ToggleGroupItem value="bowl">Bowlers</ToggleGroupItem>
          </ToggleGroup>
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger size="sm" className="w-36 shrink-0" aria-label="Sort players">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SORTS).filter(([k]) => !(hideRatings && k === "rating")).map(([k, s]) => (
                <SelectItem key={k} value={k}>Sort: {s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            className="shrink-0"
            aria-pressed={showUnavailable}
            onClick={() => setShowUnavailable((v) => !v)}
          >
            {showUnavailable ? "Hide unavailable" : `Show unavailable (${entries.filter((e) => !e.available).length})`}
          </Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="surface px-4 py-10 text-center text-sm text-muted-foreground">
          {entries.some((e) => e.available) ? "No players match these filters." : "No one in this roll fits your open positions."}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((e) => (
            <PlayerCard
              key={e.sp.key}
              entry={e}
              filledPositionIds={filledPositionIds}
              comparing={compare.includes(e.sp.key)}
              onToggleCompare={() => toggleCompare(e.sp.key)}
              onSelect={() => onSelect(e)}
              onDetails={() => setDetail(e.sp)}
              impact={impacts.get(e.sp.key)}
              hideRatings={hideRatings}
            />
          ))}
        </div>
      )}

      {comparing.length > 0 && (
        <div className="fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 lg:bottom-6">
          <div className="flex items-center gap-2 rounded-lg border border-gold/30 bg-popover px-3 py-2 shadow-2xl">
            <Scale className="size-4 text-gold" aria-hidden="true" />
            <span className="text-sm">
              {comparing.length} selected{comparing.length < 2 && " — pick one more"}
            </span>
            <Button size="sm" disabled={comparing.length < 2} onClick={() => setCompareOpen(true)}>Compare</Button>
            <Button size="icon-sm" variant="ghost" onClick={() => setCompare([])} aria-label="Clear comparison">
              <X />
            </Button>
          </div>
        </div>
      )}

      <CompareDialog entries={comparing} open={compareOpen} onOpenChange={setCompareOpen} hideRatings={hideRatings} />
      <PlayerDetailSheet
        sp={detail}
        open={!!detail}
        onOpenChange={(o) => !o && setDetail(null)}
        filledPositionIds={filledPositionIds}
        hideRatings={hideRatings}
      />
    </section>
  );
}
