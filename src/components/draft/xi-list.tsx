import { formatOf } from "@/domain/config/formats";
import { POSITIONS, positionName } from "@/domain/config/game-config";
import { overseasCount, type DraftSession, type PoolEntry } from "@/domain/draft/draft";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer, ratingProgression } from "@/domain/rating/rating";
import { displayName, periodLabel, type SeasonPlayer } from "@/domain/types";
import { roleLabel, tileName } from "@/lib/player-line";
import { cn } from "@/lib/utils";
import { OverseasMark } from "./player-list";

/** In batting order, which is how an XI is read. */
export const BATTING_ORDER = POSITIONS.toSorted((a, b) => a.battingOrder - b.battingOrder);

export const latestRating = (d: DraftSession) => ratingProgression(d.selections.map((s) => s.player)).at(-1)?.rating ?? null;

/** What a place is called on a tile. */
const slotName = (p: (typeof POSITIONS)[number]) =>
  positionName(p).replace("Opening Batter", "Opener").replace(/-order Batter$/, " order").replace("Wicketkeeper", "Keeper").replace("Fast Bowler", "Fast bowler");

const TILE = "flex min-h-[clamp(2.75rem,6.6dvh,3.5rem)] items-center justify-between gap-2 rounded-2xl px-3 py-1";
type TileProps = (id: string) => React.ComponentProps<"button">;

/** One place. With `tileProps` it is a button. */
function Tile({ id, filled, tileProps, children }: { id: string; filled: boolean; tileProps?: TileProps; children: React.ReactNode }) {
  const look = cn(TILE, filled ? "bg-tint" : "bg-mist text-quiet");
  if (!tileProps) return <li className={look}>{children}</li>;
  const { className, ...props } = tileProps(id);
  return (
    <li className="grid min-w-0">
      <button type="button" {...props} className={cn(look, "min-w-0 text-left", className)}>{children}</button>
    </li>
  );
}

const TileName = ({ sp }: { sp: SeasonPlayer }) => (
  <span className="flex items-center text-sm font-semibold">
    <span className="truncate">{tileName(displayName(sp.player))}</span>
    <OverseasMark sp={sp} />
  </span>
);

/** The players of an auction squad who are not in the XI. Places are called `bench-0` and so on. */
export function BenchGrid({ players, size, tileProps }: { players: SeasonPlayer[]; /** Places to show, at least. */ size: number; tileProps?: TileProps }) {
  return (
    <>
      <h3 className="mt-4 mb-1.5 text-sm font-medium">Bench</h3>
      <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {Array.from({ length: Math.max(size, players.length) }, (_, i) => (
          <Tile key={i} id={`bench-${i}`} filled={!!players[i]} tileProps={tileProps}>
            {players[i] ? (
              <span className="min-w-0">
                <span className="block truncate text-xs">{roleLabel(players[i])}</span>
                <TileName sp={players[i]} />
              </span>
            ) : (
              <span className="text-sm">Empty</span>
            )}
          </Tile>
        ))}
      </ol>
    </>
  );
}

/** All eleven places at a glance. `last` fills the space after them. With `tileProps`, each place is a button. */
export function XiGrid({ draft, entries, hideRatings, last, tileProps }: { tileProps?: TileProps; draft: DraftSession; entries?: PoolEntry[] | null; hideRatings: boolean; last?: React.ReactNode }) {
  return (
    <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
      {BATTING_ORDER.map((pos) => {
        const picked = draft.selections.find((s) => s.positionId === pos.id)?.player;
        const fit = entries?.filter((e) => e.available && e.openEligible.some((p) => p.id === pos.id)).length;
        return (
          <Tile key={pos.id} id={pos.id} filled={!!picked} tileProps={tileProps}>
            <span className="min-w-0">
              <span className={cn("block truncate", picked ? "text-xs" : "text-sm font-medium")}>{slotName(pos)}</span>
              {picked && <TileName sp={picked} />}
              {!picked && fit !== undefined && <span className="block text-xs">{fit === 0 ? "None here" : `${fit} here`}</span>}
            </span>
            {picked && !hideRatings && <span className="tnum font-semibold"><span className="sr-only">Rated </span>{displayRating(rateSeasonPlayer(picked).overall)}</span>}
          </Tile>
        );
      })}
      {last && <li className={cn(TILE, "lg:hidden")}>{last}</li>}
    </ol>
  );
}

/** The best rating anyone has at each place, to mark who won it. Left out where fewer than two teams filled it. */
export function bestAtPlace(drafts: DraftSession[]): Map<string, number> {
  const best = new Map<string, number>();
  for (const pos of POSITIONS) {
    const ratings = drafts.flatMap((d) => d.selections.filter((x) => x.positionId === pos.id).map((x) => displayRating(rateSeasonPlayer(x.player).overall)));
    if (ratings.length > 1) best.set(pos.id, Math.max(...ratings));
  }
  return best;
}

/** One team's column, to stand beside others: every tile is the same height, so the places line up. */
export function XiColumn({ draft, best }: { draft: DraftSession; best: Map<string, number> }) {
  return (
    <ol className="space-y-1.5">
      {BATTING_ORDER.map((pos) => {
        const picked = draft.selections.find((x) => x.positionId === pos.id)?.player;
        const rating = picked && displayRating(rateSeasonPlayer(picked).overall);
        const wins = rating !== undefined && rating === best.get(pos.id);
        return (
          <li key={pos.id} className="flex h-17 items-center justify-between gap-1.5 rounded-2xl bg-mist pr-2 pl-3">
            <span className="min-w-0">
              <span className="block truncate text-xs text-quiet">{slotName(pos)}</span>
              {picked ? (
                <>
                  <span className="block truncate text-sm leading-tight font-semibold">{tileName(displayName(picked.player), 12)}</span>
                  {/* The year comes first, so a long team name never hides it. */}
                  <span className="block truncate text-xs text-quiet">{periodLabel(picked.season)}, {picked.season.teamName}</span>
                </>
              ) : (
                <span className="block text-sm text-quiet">Empty</span>
              )}
            </span>
            {rating !== undefined && (
              <span className={cn("tnum flex h-8 min-w-9 shrink-0 items-center justify-center rounded-xl px-1.5 text-sm font-semibold", wins && "bg-ink text-white")}>
                {rating}{wins && <span className="sr-only">, best at this place</span>}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** "4 of 11 picked", with the overseas count where there is a limit. */
export function xiProgress(draft: DraftSession): string {
  const { maxOverseas } = formatOf(draft);
  const picked = `${draft.selections.length} of ${POSITIONS.length} picked`;
  return maxOverseas === null ? picked : `${picked}, ${overseasCount(draft)} of ${maxOverseas} overseas`;
}

/** Eleven segments, one per place, filled as players are picked. */
export function XiMeter({ draft }: { draft: DraftSession }) {
  return (
    <span aria-hidden="true" className="grid grid-cols-11 gap-1.5">
      {BATTING_ORDER.map((pos) => (
        <span
          key={pos.id}
          className={cn("h-2 rounded-full transition-colors duration-250", draft.selections.some((s) => s.positionId === pos.id) ? "bg-bright" : "bg-white/20")}
        />
      ))}
    </span>
  );
}
