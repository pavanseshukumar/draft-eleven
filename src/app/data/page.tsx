import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { ELIGIBILITY, POSITIONS, REQUIREMENT_LABELS, RULES } from "@/domain/config/game-config";
import { displayRating } from "@/domain/rating/display";
import { RATING_MODEL } from "@/domain/rating/rating";
import { getDataset } from "@/server/dataset";

export const metadata: Metadata = { title: "Data & methodology" };

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="surface scroll-mt-20 p-5 sm:p-6">
      <h2 className="mb-3 font-heading text-lg font-bold">{title}</h2>
      <div className="space-y-3 text-sm text-muted-foreground [&_strong]:text-foreground">{children}</div>
    </section>
  );
}

export default function DataPage() {
  const { dataset } = getDataset();
  const { meta, players } = dataset;
  const count = (f: (p: (typeof players)[number]) => boolean) => players.filter(f).length;
  const provenance = [
    ["Overseas status from Cricsheet internationals", count((p) => p.nationalitySource === "cricsheet-internationals")],
    ["Overseas status from curated overrides (unverified)", count((p) => (p.nationalitySource ?? "").startsWith("enrichment"))],
    ["Uncapped — nationality unverified", count((p) => p.overseas === "uncapped")],
    ["Bowling type from Wikidata", count((p) => p.bowlingTypeSource === "wikidata")],
    ["Bowling type curated (unverified)", count((p) => (p.bowlingTypeSource ?? "").startsWith("enrichment") && !p.bowlingTypeVerified)],
    ["Bowling type unknown", count((p) => p.bowlingType === null)],
    ["Wicketkeepers (recorded stumpings)", count((p) => p.wicketkeeperSource === "cricsheet-stumpings")],
  ] as const;

  return (
    <>
      <PageHeader
        eyebrow="Data & methodology"
        title="Where the numbers come from"
        description="Draft XI never invents historical records. Every player-team-season and statistic is derived from published ball-by-ball data; anything the sources cannot supply is marked as missing."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Dataset">
          {meta.kind === "demo" ? (
            <p><strong>Demo dataset in use.</strong> All teams, players and statistics are fictional and exist only for UI development.</p>
          ) : (
            <p>
              <strong>{meta.counts.matches.toLocaleString()}</strong> IPL matches, <strong>{meta.counts.players.toLocaleString()}</strong> players
              and <strong>{meta.counts.playerSeasons.toLocaleString()}</strong> player-team-season records covering {meta.seasons[0]}–
              {meta.seasons[meta.seasons.length - 1]}. Generated {new Date(meta.generatedAt).toLocaleDateString()}.
            </p>
          )}
          <ul className="space-y-2">
            {meta.sources.map((s) => (
              <li key={s.name}>
                <strong>{s.name}</strong> — {s.use}. <span className="text-xs">Licence: {s.license}.</span>{" "}
                {s.url.startsWith("http") && (
                  <a className="text-gold underline-offset-4 hover:underline" href={s.url} target="_blank" rel="noreferrer">
                    Source
                  </a>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs">
            Cricsheet data is made available under the Open Data Commons Attribution License. Franchise names are used factually;
            no logos, photographs or trademarked artwork are included.
          </p>
        </Section>

        <Section title="Field provenance">
          <table className="tnum w-full text-sm">
            <tbody>
              {provenance.map(([label, n]) => (
                <tr key={label} className="border-t border-border first:border-0">
                  <td className="py-1.5 pr-3">{label}</td>
                  <td className="py-1.5 text-right font-semibold text-foreground">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs">
            Batting position is the order of arrival at the crease. Bowling type (pace or spin) is not in Cricsheet; players without
            a known type can only fill the generic Bowler and All-rounder positions. The full import validation report is in{" "}
            <code className="text-foreground">data/processed/validation_report.md</code>.
          </p>
        </Section>

        <Section title="Positions & eligibility">
          <ul className="grid gap-1 sm:grid-cols-2">
            {POSITIONS.map((p) => (
              <li key={p.id}>
                <strong>{p.label}</strong> — {REQUIREMENT_LABELS[p.requirement]}
              </li>
            ))}
          </ul>
          <p>
            Thresholds: opener share ≥ {ELIGIBILITY.openerShare * 100}% of innings; top four ≥ {ELIGIBILITY.topOrderShare * 100}%;
            3–6 ≥ {ELIGIBILITY.middleOrderShare * 100}%; finisher at 5–8 ≥ {ELIGIBILITY.finisherShare * 100}% with strike rate ≥{" "}
            {ELIGIBILITY.finisherMinStrikeRate}; regular bowler ≥ {ELIGIBILITY.bowlerBallsPerMatch / 6} overs per match. Season data is
            used when a player batted at least {ELIGIBILITY.minSeasonInningsForSample} innings, otherwise IPL career data.
          </p>
          <p>
            Team rules: exactly {RULES.squadSize} players, at most {RULES.maxOverseas} overseas, at least {RULES.minWicketkeepers}{" "}
            wicketkeeper and {RULES.minBowlingOptions} genuine bowling options. {RULES.maxRolls} rolls and {RULES.maxRerolls} rerolls per
            draft.
          </p>
        </Section>

        <Section title="Rating model" id="rating">
          <p>Every index compares a player with the league average of the same season, so different eras are comparable.</p>
          <ul className="space-y-1 font-mono text-xs text-foreground">
            <li>batting = 50 + {RATING_MODEL.battingWeights.sr}·ln(SR index) + {RATING_MODEL.battingWeights.avg}·ln(average index)</li>
            <li>bowling = 50 − {RATING_MODEL.bowlingWeights.econ}·ln(economy index) + {RATING_MODEL.bowlingWeights.wkt}·ln(wicket index)</li>
          </ul>
          <p>
            Small samples are blended with the player&apos;s IPL career ({RATING_MODEL.srPriorBalls} balls for strike rate,{" "}
            {RATING_MODEL.avgPriorDismissals} dismissals for average, {RATING_MODEL.bowlPriorBalls} balls for bowling), and careers are
            blended towards a below-average prior, so limited evidence is never assumed to be excellent.
          </p>
          <p>
            <strong>Display scale.</strong> The formulas score a league-average player 50. Player, batting, bowling and team ratings are
            then stretched for the screen: 50 is shown as {displayRating(50)}, 60 as {displayRating(60)}, 70 as {displayRating(70)} and 84
            as {displayRating(84)}. An average IPL side is shown at about 70. This changes only the numbers you see. Versus results use the
            underlying scores.
          </p>
          <p>
            <strong>Team rating</strong> (your final score, and what decides versus matches) = 0.45 × batting (mean of the best seven batting ratings) + 0.45 ×
            bowling (mean of the best five bowling ratings) + 0.10 × balance (40, plus 15 for each player shown at {displayRating(45)}+ with both bat
            and ball, capped at 99). It is worked out from the underlying
            scores and then put on the display scale, so it can differ by a few points from the same sum done with the numbers shown.
            Level team ratings are separated by the average player rating, which is scaled the same way.
          </p>
          <p>
            <strong>While you draft,</strong> every open position counts as a weak stand-in shown at{" "}
            {displayRating(RATING_MODEL.openPositionScore)} for both batting and bowling. ▲ or ▼ is how much the team rating moves
            when your pick replaces one. ▼ means the pick is weaker than the stand-in where it counts. A complete XI has no
            stand-ins, so they never affect the final rating.
          </p>
        </Section>

      </div>
    </>
  );
}
