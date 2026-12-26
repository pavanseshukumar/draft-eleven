"use client";

import { Check, X } from "lucide-react";
import { RatingBar } from "@/components/shared/stat";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { eligibilityMatrix, roleProfile } from "@/domain/eligibility/eligibility";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName, type SeasonPlayer } from "@/domain/types";
import { cn } from "@/lib/utils";
import { OverseasBadge, PlayerAvatar } from "./player-bits";
import { BattingTable, BowlingTable } from "./stat-tables";

const SOURCE_LABEL: Record<string, string> = {
  "cricsheet-internationals": "Cricsheet international appearances",
  "cricsheet-stumpings": "Recorded IPL stumpings (Cricsheet)",
  wikidata: "Wikidata (CC0)",
};
const sourceText = (s: string | null, verified: boolean) =>
  s ? `${SOURCE_LABEL[s] ?? s.replace("enrichment:", "Enrichment: ")}${verified ? "" : " — unverified"}` : "Not available";

export function PlayerDetailSheet({
  sp,
  open,
  onOpenChange,
  filledPositionIds,
  hideRatings = false,
}: {
  sp: SeasonPlayer | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filledPositionIds?: Set<string>;
  hideRatings?: boolean;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {sp && <Detail sp={sp} filled={filledPositionIds ?? new Set()} hideRatings={hideRatings} />}
      </SheetContent>
    </Sheet>
  );
}

function Detail({ sp, filled, hideRatings }: { sp: SeasonPlayer; filled: Set<string>; hideRatings: boolean }) {
  const p = sp.player;
  const name = displayName(p);
  const profile = roleProfile(sp);
  const rating = rateSeasonPlayer(sp);
  const matrix = eligibilityMatrix(sp);
  return (
    <>
      <SheetHeader className="border-b border-border">
        <div className="flex items-center gap-3">
          <PlayerAvatar name={name} className="size-12" />
          <div className="min-w-0">
            <SheetTitle className="font-heading text-xl">{name}</SheetTitle>
            <SheetDescription>
              {sp.season.teamName} · {sp.season.season} · {profile.primaryRole}
            </SheetDescription>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <OverseasBadge player={p} />
        </div>
      </SheetHeader>

      <div className="space-y-6 px-4 pb-8">
        {!hideRatings && (
          <section aria-labelledby="ratings-h">
            <h3 id="ratings-h" className="eyebrow mb-2">Season rating (era-adjusted)</h3>
            <div className="space-y-1.5">
              <RatingBar label="Bat" value={displayRating(rating.batting)} />
              <RatingBar label="Bowl" value={displayRating(rating.bowling)} tone="blue" />
              <RatingBar label="Overall" value={displayRating(rating.overall)} tone="green" />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Strike rate {(rating.bat.srIdx * 100).toFixed(0)}% and average {(rating.bat.avgIdx * 100).toFixed(0)}% of the{" "}
              {sp.season.season} league norm
              {rating.bowling !== null &&
                `; concedes ${(rating.bowl.runIdx * 100).toFixed(0)}% of league economy, takes wickets at ${(rating.bowl.wktIdx * 100).toFixed(0)}% of league rate`}
              . Small samples are blended with IPL career figures.
            </p>
          </section>
        )}

        <section aria-labelledby="bat-h">
          <h3 id="bat-h" className="eyebrow mb-2">Batting</h3>
          <BattingTable rows={[{ label: String(sp.season.season), line: sp.season }, { label: "IPL career", line: p.career }]} />
        </section>
        <section aria-labelledby="bowl-h">
          <h3 id="bowl-h" className="eyebrow mb-2">Bowling & fielding</h3>
          <BowlingTable rows={[{ label: String(sp.season.season), line: sp.season }, { label: "IPL career", line: p.career }]} />
        </section>

        <section aria-labelledby="elig-h">
          <h3 id="elig-h" className="eyebrow mb-2">Position eligibility</h3>
          <ul className="divide-y divide-border rounded-md border border-border">
            {matrix.map((m) => (
              <li key={m.position.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                {m.eligible ? (
                  <Check className="mt-0.5 size-4 shrink-0 text-victory" aria-label="Eligible" />
                ) : (
                  <X className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not eligible" />
                )}
                <div className="min-w-0 flex-1">
                  <div className={cn("font-medium", !m.eligible && "text-muted-foreground")}>
                    {m.position.label}
                    {m.eligible && filled.has(m.position.id) && <span className="ml-2 text-xs text-muted-foreground">(filled)</span>}
                  </div>
                  <div className="text-xs text-muted-foreground">{m.reason}</div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Batting positions use order of arrival at the crease{" "}
            {profile.battingSample === "season" ? `in ${sp.season.season}` : "across the IPL career (small season sample)"}.
          </p>
        </section>

        <section aria-labelledby="prov-h">
          <h3 id="prov-h" className="eyebrow mb-2">Data provenance</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
            <dt className="text-muted-foreground">Team & statistics</dt>
            <dd>Cricsheet ball-by-ball data (ODC-BY)</dd>
            <dt className="text-muted-foreground">Nationality</dt>
            <dd>{sourceText(p.nationalitySource, p.nationalityVerified)}</dd>
            <dt className="text-muted-foreground">Bowling type</dt>
            <dd>{p.bowlingType ? `${p.bowlingType} — ${sourceText(p.bowlingTypeSource, p.bowlingTypeVerified)}` : "Not available"}</dd>
            <dt className="text-muted-foreground">Wicketkeeper</dt>
            <dd>{p.wicketkeeper ? sourceText(p.wicketkeeperSource, true) : "No"}</dd>
          </dl>
        </section>
      </div>
    </>
  );
}
