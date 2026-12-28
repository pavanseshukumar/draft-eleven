"use client";

import { motion } from "framer-motion";
import { Check, Info, Lock } from "lucide-react";
import { MiniStat, RatingDelta } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import type { PoolEntry } from "@/domain/draft/draft";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName } from "@/domain/types";
import { highScore, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { OverseasBadge, PlayerAvatar } from "./player-bits";

export function PlayerCard({
  entry,
  filledPositionIds,
  comparing,
  onToggleCompare,
  onSelect,
  onDetails,
  impact,
  hideRatings = false,
}: {
  entry: PoolEntry;
  filledPositionIds: Set<string>;
  comparing: boolean;
  onToggleCompare: () => void;
  onSelect: () => void;
  onDetails: () => void;
  /** Projected change in team rating if this player is picked. */
  impact?: number | null;
  hideRatings?: boolean;
}) {
  const { sp, profile, matrix, available, unavailableText } = entry;
  const s = sp.season;
  const rating = rateSeasonPlayer(sp);
  const eligible = matrix.filter((m) => m.eligible);
  const name = displayName(sp.player);
  const target = entry.openEligible.length === 1 ? entry.openEligible[0].label : null;
  const summary = [
    s.bat.hs !== null ? `${num(s.bat.runs)} runs · ${s.bat.sr === null ? `avg ${num(s.bat.avg, 1)}` : `SR ${num(s.bat.sr, 1)}`}` : null,
    s.bowl.balls ? `${s.bowl.wkts} wkts · econ ${num(s.bowl.econ, 2)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      aria-label={`${name}${available ? "" : ", unavailable"}`}
      className={cn(
        "group surface flex min-w-0 flex-col gap-2.5 p-3 transition-colors sm:gap-3 sm:p-4",
        available ? "hover:border-gold/35" : "opacity-60",
      )}
    >
      <header className="flex items-start gap-3">
        <PlayerAvatar name={name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 truncate font-heading text-[0.95rem] font-bold">{name}</h3>
            <OverseasBadge sp={sp} />
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {profile.primaryRole}
            {profile.secondaryRole ? ` · ${profile.secondaryRole}` : ""}
            {sp.player.bowlingStyle ? ` · ${sp.player.bowlingStyle}` : ""}
          </p>
          <p className="tnum truncate text-xs text-foreground/80 sm:hidden">
            {s.matches} M{summary ? ` · ${summary}` : ""}
          </p>
        </div>
        {!hideRatings && (
          <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
            <span className="tnum font-heading text-lg leading-none font-extrabold text-gold">{displayRating(rating.overall)}</span>
            <span className="text-[0.6rem] tracking-wider text-muted-foreground uppercase">Rating</span>
            {available && impact !== undefined && impact !== null && (
              <span className="mt-1 flex items-center gap-1 text-[0.6rem] tracking-wider text-muted-foreground uppercase">
                Team <RatingDelta delta={impact} />
              </span>
            )}
          </div>
        )}
      </header>

      <dl className="hidden grid-cols-5 gap-2 rounded-md bg-muted/60 px-3 py-2 sm:grid">
        <MiniStat label="M" value={s.matches} />
        <MiniStat label="Runs" value={num(s.bat.runs)} />
        <MiniStat label="Avg" value={num(s.bat.avg, 1)} />
        <MiniStat label="SR" value={num(s.bat.sr, 1)} />
        <MiniStat label="HS" value={highScore(s.bat.hs, s.bat.hsNo)} />
        <MiniStat label="Wkts" value={s.bowl.balls ? s.bowl.wkts : "—"} />
        <MiniStat label="Econ" value={num(s.bowl.econ, 2)} />
        <MiniStat label="Ovrs" value={s.bowl.balls ? s.bowl.overs : "—"} />
        <MiniStat label="Best" value={s.bowl.best ?? "—"} />
        <MiniStat label="Ct/St" value={`${s.fld.ct}/${s.fld.st}`} />
      </dl>

      <div>
        <p className="sr-only">Eligible positions:</p>
        <ul className="flex flex-wrap gap-1.5">
          {eligible.length === 0 && <li className="text-xs text-muted-foreground">No eligible position</li>}
          {eligible.map((m) => {
            const filled = filledPositionIds.has(m.position.id);
            return (
              <li
                key={m.position.id}
                title={m.reason}
                className={cn(
                  "rounded border px-1.5 py-0.5 text-[0.7rem] font-medium",
                  filled
                    ? "border-border text-muted-foreground line-through decoration-muted-foreground/60"
                    : "border-gold/40 bg-gold/10 text-gold-soft",
                )}
              >
                {m.position.label}
                {filled && <span className="sr-only"> (filled)</span>}
              </li>
            );
          })}
        </ul>
      </div>

      {!available && unavailableText && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Lock className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          {unavailableText}
        </p>
      )}

      <footer className="mt-auto flex items-center gap-2 pt-1">
        <Button size="lg" onClick={onSelect} disabled={!available} className="h-11 min-w-0 flex-1 font-semibold sm:h-9">
          {!available ? "Unavailable" : target ? <span className="truncate">Pick · {target}</span> : "Pick · choose position"}
        </Button>
        <Button size="icon-lg" variant="outline" onClick={onDetails} aria-label={`Details for ${name}`} className="size-11 sm:size-9">
          <Info />
        </Button>
        <Button
          size="sm"
          variant={comparing ? "secondary" : "ghost"}
          onClick={onToggleCompare}
          aria-pressed={comparing}
          aria-label={`${comparing ? "Remove" : "Add"} ${name} ${comparing ? "from" : "to"} comparison`}
          className="hidden sm:inline-flex"
        >
          {comparing && <Check />}
          Compare
        </Button>
      </footer>
    </motion.article>
  );
}
