import { Chip, ROW, RowText } from "@/components/ui/row";
import { formatOf } from "@/domain/config/formats";
import { POSITIONS, positionName, REQUIREMENT_LABELS } from "@/domain/config/game-config";
import { overseasCount, type DraftSession, type PoolEntry } from "@/domain/draft/draft";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer, ratingProgression } from "@/domain/rating/rating";
import { displayName, recordLabel } from "@/domain/types";
import { cn } from "@/lib/utils";
import { OverseasMark } from "./player-list";

/** In batting order, which is how an XI is read. */
export const BATTING_ORDER = POSITIONS.toSorted((a, b) => a.battingOrder - b.battingOrder);

export const latestRating = (d: DraftSession) => ratingProgression(d.selections.map((s) => s.player)).at(-1)?.rating ?? null;

/** An XI as it stands. Open places say what they need, and how many players in the roll could fill them. */
export function XiList({ draft, entries, hideRatings }: { draft: DraftSession; entries?: PoolEntry[] | null; hideRatings: boolean }) {
  return (
    <ol>
      {BATTING_ORDER.map((pos) => {
        const picked = draft.selections.find((s) => s.positionId === pos.id)?.player;
        if (picked)
          return (
            <li key={pos.id} className={ROW}>
              <RowText name={<>{displayName(picked.player)}<OverseasMark sp={picked} /></>} note={`${positionName(pos)}, ${recordLabel(picked.season)}`} />
              {!hideRatings && <Chip value={displayRating(rateSeasonPlayer(picked).overall)} unit="rating" />}
            </li>
          );
        const fit = entries?.filter((e) => e.available && e.openEligible.some((p) => p.id === pos.id)).length;
        return (
          <li key={pos.id} className="flex min-h-15 items-center justify-between gap-4 text-quiet">
            <span className="min-w-0">
              <span className="block font-medium">{positionName(pos)}</span>
              <span className="block text-sm">{REQUIREMENT_LABELS[pos.requirement]}</span>
            </span>
            {fit !== undefined && <span className="tnum shrink-0 text-sm">{fit === 0 ? "None here" : `${fit} here`}</span>}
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
