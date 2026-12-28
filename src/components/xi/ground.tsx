"use client";

import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { formatOf } from "@/domain/config/formats";
import { POSITIONS, REQUIREMENT_LABELS, type PositionDef } from "@/domain/config/game-config";
import type { DraftSelection } from "@/domain/draft/draft";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName, periodLabel } from "@/domain/types";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";

const ZONES: { id: PositionDef["zone"][]; label: string }[] = [
  { id: ["top"], label: "Top order" },
  { id: ["middle"], label: "Middle order" },
  { id: ["keeper"], label: "Behind the stumps" },
  { id: ["attack"], label: "Bowling attack" },
];

function Slot({ position, selection, onOpen, index }: { position: PositionDef; selection?: DraftSelection; onOpen?: (s: DraftSelection) => void; index: number }) {
  if (!selection) {
    return (
      <div className="flex min-h-[84px] w-full flex-col justify-center rounded-md border border-dashed border-ivory/20 bg-navy/40 p-2.5 sm:min-h-[92px] sm:p-3 text-left">
        <div className="flex items-center gap-1.5 text-[0.65rem] font-semibold tracking-wider text-muted-foreground uppercase">
          <Plus className="size-3" aria-hidden="true" /> {position.label}
        </div>
        <div className="mt-1 text-xs text-muted-foreground/80">{REQUIREMENT_LABELS[position.requirement]}</div>
        <span className="sr-only">Open position</span>
      </div>
    );
  }
  const sp = selection.player;
  const r = rateSeasonPlayer(sp);
  const keyStat =
    position.zone === "attack"
      ? `${sp.season.bowl.wkts} wkts · econ ${num(sp.season.bowl.econ, 2)}`
      : `${num(sp.season.bat.runs)} runs · ${sp.season.bat.sr === null ? `avg ${num(sp.season.bat.avg, 1)}` : `SR ${num(sp.season.bat.sr, 1)}`}`;
  return (
    <motion.button
      type="button"
      onClick={() => onOpen?.(selection)}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.03 }}
      className="group flex min-h-[84px] w-full min-w-0 flex-col rounded-md border border-gold/25 bg-navy/80 p-2.5 sm:min-h-[92px] sm:p-3 text-left shadow-[0_6px_20px_-12px_rgb(0_0_0/0.8)] transition-colors hover:border-gold/60"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[0.62rem] font-semibold tracking-wider text-gold uppercase">{position.label}</span>
        <span className="tnum font-heading text-sm font-extrabold text-gold-soft">{displayRating(r.overall)}</span>
      </div>
      <div className="mt-1 truncate font-heading text-sm font-bold">{displayName(sp.player)}</div>
      <div className="truncate text-[0.7rem] text-muted-foreground">
        {sp.season.teamName} · {periodLabel(sp.season)}
        {formatOf(sp).maxOverseas !== null && sp.player.overseas === "overseas" && " · OS"}
      </div>
      <div className="tnum mt-auto truncate pt-1 text-[0.7rem] text-ivory/80">{keyStat}</div>
    </motion.button>
  );
}

/** Cricket-ground inspired formation: batting order towards the top, attack at the bottom. */
export function Ground({ selections, onOpen }: { selections: DraftSelection[]; onOpen?: (s: DraftSelection) => void }) {
  const byId = new Map(selections.map((s) => [s.positionId, s]));
  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-pitch p-3 sm:p-8">
      {/* Field markings */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-[4%] rounded-[50%] border border-ivory/[0.07] bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--victory)_10%,transparent),transparent_70%)]" />
        <div className="absolute inset-[22%] rounded-[50%] border border-dashed border-ivory/[0.08]" />
        <div className="absolute top-1/2 left-1/2 h-[34%] w-[5%] min-w-6 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-wicket/[0.10] ring-1 ring-wicket/15" />
      </div>
      <div className="relative space-y-4 sm:space-y-5">
        {ZONES.map((zone) => {
          const positions = POSITIONS.filter((p) => zone.id.includes(p.zone));
          return (
            <section key={zone.label} aria-label={zone.label}>
              <h3 className="eyebrow mb-2 text-center text-[0.62rem]">{zone.label}</h3>
              <div
                className={cn(
                  "mx-auto grid gap-2 sm:gap-2.5",
                  positions.length === 1 && "max-w-[50%] grid-cols-1 sm:max-w-[220px]",
                  positions.length === 3 && "max-w-2xl grid-cols-2 sm:grid-cols-3",
                  positions.length === 4 && "max-w-3xl grid-cols-2 sm:grid-cols-4",
                )}
              >
                {positions.map((p, i) => (
                  <Slot key={p.id} position={p} selection={byId.get(p.id)} onOpen={onOpen} index={i} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
