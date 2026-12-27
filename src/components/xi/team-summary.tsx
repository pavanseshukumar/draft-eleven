import { CheckCircle2, XCircle } from "lucide-react";
import { RatingBar } from "@/components/shared/stat";
import { formatOf, type FormatConfig } from "@/domain/config/formats";
import { POSITIONS, RULES } from "@/domain/config/game-config";
import type { DraftSelection } from "@/domain/draft/draft";
import { displayRating } from "@/domain/rating/display";
import { teamStrength } from "@/domain/rating/rating";
import { validateTeam } from "@/domain/team/validation";
import { cn } from "@/lib/utils";

export function TeamSummary({
  selections,
  complete,
  format = formatOf(selections[0]?.player),
}: {
  selections: DraftSelection[];
  complete: boolean;
  format?: FormatConfig;
}) {
  const v = validateTeam(selections, POSITIONS, format.id);
  const strength = selections.length ? teamStrength(selections.map((s) => s.player)) : null;
  const cells = [
    { label: "Filled", value: `${selections.length}/${POSITIONS.length}` },
    { label: "Remaining", value: POSITIONS.length - selections.length },
    ...(format.maxOverseas !== null ? [{ label: "Overseas", value: `${v.overseas}/${format.maxOverseas}` }] : []),
    { label: "Bowling options", value: `${v.bowlingOptions}/${RULES.minBowlingOptions}+` },
    { label: "Wicketkeeper", value: v.wicketkeepers ? "Yes" : "No" },
    ...(format.maxOverseas !== null ? [{ label: "Uncapped", value: v.uncapped }] : []),
  ];
  return (
    <div className="space-y-5">
      {strength && (
        <div className="max-lg:hidden">
          <TeamRatingCard selections={selections} complete={complete} />
        </div>
      )}

      <section aria-labelledby="balance-h" className="surface p-4">
        <h2 id="balance-h" className="mb-3 font-heading text-sm font-bold">Team balance</h2>
        <dl className="grid grid-cols-3 gap-3">
          {cells.map((c) => (
            <div key={c.label}>
              <dt className="text-[0.65rem] tracking-wider text-muted-foreground uppercase">{c.label}</dt>
              <dd className="tnum font-heading text-lg font-bold">{c.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="valid-h" className="surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="valid-h" className="font-heading text-sm font-bold">Validation</h2>
          <span className={cn("text-xs font-semibold", v.valid ? "text-victory" : "text-muted-foreground")}>
            {v.valid ? "Valid XI" : "Not complete"}
          </span>
        </div>
        <ul className="space-y-2">
          {v.checks.map((c) => (
            <li key={c.id} className="flex items-start gap-2 text-sm">
              {c.ok ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-victory" aria-label="Passed" />
              ) : (
                <XCircle className="mt-0.5 size-4 shrink-0 text-error" aria-label="Not yet met" />
              )}
              <div>
                <div>{c.label}</div>
                <div className="text-xs text-muted-foreground">{c.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The headline number: the team rating with its batting, bowling and balance parts. */
export function TeamRatingCard({ selections, complete }: { selections: DraftSelection[]; complete: boolean }) {
  if (!selections.length) return null;
  const strength = teamStrength(selections.map((s) => s.player));
  return (
    <section aria-label={complete ? "Final team rating" : "Team rating so far"} className="surface p-4">
      <h2 className="eyebrow">{complete ? "Final team rating" : "Team rating so far"}</h2>
      <p className="tnum mt-1 font-heading text-5xl font-extrabold text-gold">{displayRating(strength.overall)}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        45% batting, 45% bowling and 10% balance, out of 99.
        {!complete && " Open positions count as a weak stand-in, so it climbs as you fill them."}
      </p>
      <div className="mt-4 space-y-1.5 border-t border-border pt-3">
        <RatingBar label="Batting" value={displayRating(strength.batting)} />
        <RatingBar label="Bowling" value={displayRating(strength.bowling)} tone="blue" />
        <RatingBar label="Balance" value={strength.allRound} tone="green" />
      </div>
    </section>
  );
}
