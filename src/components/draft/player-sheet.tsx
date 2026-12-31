"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { ROW, TAP_ROW, RowText } from "@/components/ui/row";
import { Sheet } from "@/components/ui/sheet";
import { formatOf } from "@/domain/config/formats";
import { positionName } from "@/domain/config/game-config";
import type { PoolEntry } from "@/domain/draft/draft";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer, ratingImpact } from "@/domain/rating/rating";
import { displayName, recordLabel, type SeasonPlayer, type StatLine } from "@/domain/types";
import { highScore, num } from "@/lib/format";
import { roleLabel } from "@/lib/player-line";
import { cn } from "@/lib/utils";

const statsOf = ({ matches, bat, bowl, fld }: StatLine): [string, string][] => {
  const bowled = bowl.balls > 0;
  return [
    ["Matches", num(matches)],
    ["Runs", num(bat.runs)],
    ["Batting average", num(bat.avg, 2)],
    ["Strike rate", num(bat.sr, 1)],
    ["High score", highScore(bat.hs, bat.hsNo)],
    ["50s and 100s", `${bat.fifties} and ${bat.hundreds}`],
    ["Wickets", num(bowled ? bowl.wkts : null)],
    ["Bowling average", num(bowl.avg, 2)],
    ["Economy", num(bowl.econ, 2)],
    ["Best bowling", (bowled && bowl.best) || num(null)],
    ["Catches", num(fld.ct)],
    ["Stumpings", num(fld.st)],
  ];
};

function Record({ sp }: { sp: SeasonPlayer }) {
  const { hasSeasons, careerLabel } = formatOf(sp);
  const season = statsOf(sp.season);
  const career = hasSeasons ? statsOf(sp.player.career) : null;
  const wiki = sp.season.wikipedia;
  return (
    <details className="group mt-5">
      <summary className="flex min-h-11 items-center gap-1.5 font-medium">
        Full record <ChevronDown className="size-5 transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <table className="tnum mt-1 w-full text-sm">
        <thead>
          <tr className="text-quiet">
            <th scope="col" className="sr-only">Statistic</th>
            <th scope="col" className="pb-1 text-right font-normal">{hasSeasons ? sp.season.season : careerLabel}</th>
            {career && <th scope="col" className="w-28 pb-1 text-right font-normal">{careerLabel}</th>}
          </tr>
        </thead>
        <tbody>
          {season.map(([label, value], i) => (
            <tr key={label} className="border-t border-line">
              <th scope="row" className="py-2 text-left font-normal">{label}</th>
              <td className="text-right font-semibold">{value}</td>
              {career && <td className="text-right">{career[i][1]}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-quiet">
        {wiki ? (
          <>
            Career totals from{" "}
            <a className="link" href={`https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(wiki.title)}&oldid=${wiki.revision}`} target="_blank" rel="noreferrer">
              {wiki.title} on Wikipedia
            </a>{" "}
            (CC BY-SA 4.0). The rest from Cricsheet.
          </>
        ) : (
          "From Cricsheet ball-by-ball records."
        )}{" "}
        A dash means there is no figure.
      </p>
    </details>
  );
}

/** One player: their record, and the open places they could take. Tapping a place makes the pick. */
export function PlayerSheet({
  entry,
  side,
  clock,
  team,
  busy,
  hideRatings,
  onPick,
  onClose,
}: {
  entry: PoolEntry | null;
  side: number | null;
  /** Time left, in party mode. */
  clock?: React.ReactNode;
  team: SeasonPlayer[];
  busy: boolean;
  hideRatings: boolean;
  onPick: (entry: PoolEntry, positionId: string) => void;
  onClose: () => void;
}) {
  if (!entry) return null;
  const { sp } = entry;
  const impact = ratingImpact(team, sp);
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()} side={side} clock={clock} title={displayName(sp.player)} description={`${roleLabel(sp)}, ${recordLabel(sp.season)}`}>
      {!hideRatings && (
        <p className="mb-3">
          Rated <strong className="tnum font-semibold">{displayRating(rateSeasonPlayer(sp).overall)}</strong>.
          {entry.available && (
            <span className="tnum">
              {impact.before === null
                ? ` Your team rating would start at ${impact.after}.`
                : impact.before === impact.after
                  ? ` Your team rating would stay at ${impact.after}.`
                  : ` Your team rating would go from ${impact.before} to ${impact.after}.`}
            </span>
          )}
        </p>
      )}
      {entry.available ? (
        <ul>
          {/* Two open places for the same job are one choice. */}
          {entry.openEligible.filter((p, i, all) => all.findIndex((q) => q.requirement === p.requirement) === i).map((p) => (
            <li key={p.id}>
              <button type="button" disabled={busy} className={TAP_ROW} onClick={() => onPick(entry, p.id)}>
                <RowText name={`Pick as ${positionName(p).toLowerCase()}`} note={entry.matrix.find((m) => m.position.id === p.id)?.reason} />
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-white"><ChevronRight className="size-5" aria-hidden="true" /></span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn(ROW, "text-quiet")}>{entry.unavailableText}</p>
      )}
      <Record sp={sp} />
    </Sheet>
  );
}
