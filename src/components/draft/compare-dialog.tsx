"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PoolEntry } from "@/domain/draft/draft";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName } from "@/domain/types";
import { highScore, num } from "@/lib/format";
import { cn } from "@/lib/utils";

type Row = { label: string; get: (e: PoolEntry) => number | null; fmt?: (v: number | null, e: PoolEntry) => string; better: "high" | "low" };

const RATING_ROWS: Row[] = [
  { label: "Overall rating", get: (e) => displayRating(rateSeasonPlayer(e.sp).overall), better: "high" },
  { label: "Batting rating", get: (e) => displayRating(rateSeasonPlayer(e.sp).batting), better: "high" },
  { label: "Bowling rating", get: (e) => displayRating(rateSeasonPlayer(e.sp).bowling), better: "high" },
];

const STAT_ROWS: Row[] = [
  { label: "Matches", get: (e) => e.sp.season.matches, better: "high" },
  { label: "Runs", get: (e) => e.sp.season.bat.runs, better: "high" },
  { label: "Batting average", get: (e) => e.sp.season.bat.avg, fmt: (v) => num(v, 2), better: "high" },
  { label: "Strike rate", get: (e) => e.sp.season.bat.sr, fmt: (v) => num(v, 1), better: "high" },
  { label: "Highest score", get: (e) => e.sp.season.bat.hs, fmt: (_, e) => highScore(e.sp.season.bat.hs, e.sp.season.bat.hsNo), better: "high" },
  { label: "Wickets", get: (e) => (e.sp.season.bowl.balls ? e.sp.season.bowl.wkts : null), better: "high" },
  { label: "Economy", get: (e) => e.sp.season.bowl.econ, fmt: (v) => num(v, 2), better: "low" },
  { label: "Bowling average", get: (e) => e.sp.season.bowl.avg, fmt: (v) => num(v, 2), better: "low" },
  { label: "Bowling SR", get: (e) => e.sp.season.bowl.sr, fmt: (v) => num(v, 1), better: "low" },
  { label: "Catches", get: (e) => e.sp.season.fld.ct, better: "high" },
];

export function CompareDialog({
  entries,
  open,
  onOpenChange,
  hideRatings = false,
}: {
  entries: PoolEntry[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  hideRatings?: boolean;
}) {
  const rows = hideRatings ? STAT_ROWS : [...RATING_ROWS, ...STAT_ROWS];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-heading">Compare players</DialogTitle>
          <DialogDescription>Season statistics for the rolled team-season. Best value in each row is highlighted.</DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="tnum w-full text-sm">
            <thead>
              <tr>
                <th scope="col" className="sr-only">Statistic</th>
                {entries.map((e) => (
                  <th key={e.sp.key} scope="col" className="px-2 pb-2 text-right font-heading font-bold">
                    {displayName(e.sp.player)}
                    <div className="text-xs font-normal text-muted-foreground">{e.profile.primaryRole}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const vals = entries.map(row.get);
                const valid = vals.filter((v): v is number => v !== null);
                const best = valid.length > 1 ? (row.better === "high" ? Math.max(...valid) : Math.min(...valid)) : null;
                return (
                  <tr key={row.label} className="border-t border-border">
                    <th scope="row" className="py-1.5 pr-3 text-left font-normal text-muted-foreground">{row.label}</th>
                    {entries.map((e, i) => (
                      <td key={e.sp.key} className={cn("px-2 text-right", best !== null && vals[i] === best && "font-bold text-gold")}>
                        {row.fmt ? row.fmt(vals[i], e) : num(vals[i])}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
