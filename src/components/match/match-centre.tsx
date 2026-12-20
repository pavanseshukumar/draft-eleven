"use client";

import { ArrowLeft, Award, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Disclaimer } from "@/components/campaign/disclaimer";
import { FranchiseBadge } from "@/components/brand/franchise-badge";
import { useGame } from "@/components/game/game-provider";
import { PageSkeleton } from "@/components/shared/loading";
import { EmptyState } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { PITCH_LABELS } from "@/domain/simulation/types";
import { ManhattanChart, WormChart } from "./charts";
import { InningsScorecard } from "./scorecard";

export function MatchCentre({ campaignId, matchNo }: { campaignId: string; matchNo: number }) {
  const game = useGame();
  if (!game.ready) return <PageSkeleton />;
  const campaign = game.state!.campaigns.find((c) => c.id === campaignId);
  const fixture = campaign?.fixtures.find((f) => f.matchNo === matchNo);
  if (!campaign || !fixture?.result) {
    return (
      <EmptyState
        title="Match not found"
        action={<Button asChild><Link href="/campaign">Back to campaign</Link></Button>}
      >
        This match has not been played yet, or it belongs to a campaign saved elsewhere.
      </EmptyState>
    );
  }
  const r = fixture.result;
  const o = fixture.opponent;
  const nameOf = (side: "A" | "B") => (side === "A" ? campaign.teamName : `${o.name} ${o.season}`);
  const colorOf = (side: "A" | "B") => (side === "A" ? "#d6ad68" : o.color);
  const won = r.winner === "A";
  const playedNos = campaign.fixtures.filter((f) => f.result).map((f) => f.matchNo);
  const prev = playedNos.filter((n) => n < matchNo).pop();
  const next = playedNos.find((n) => n > matchNo);

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <Button asChild variant="ghost" size="sm">
          <Link href="/campaign"><ArrowLeft /> Campaign</Link>
        </Button>
        <div className="flex gap-1">
          <Button asChild={!!prev} variant="ghost" size="icon-sm" disabled={!prev} aria-label="Previous match">
            {prev ? <Link href={`/match/${campaign.id}/${prev}`}><ChevronLeft /></Link> : <ChevronLeft />}
          </Button>
          <Button asChild={!!next} variant="ghost" size="icon-sm" disabled={!next} aria-label="Next match">
            {next ? <Link href={`/match/${campaign.id}/${next}`}><ChevronRight /></Link> : <ChevronRight />}
          </Button>
        </div>
      </div>

      <section className="surface mb-5 overflow-hidden" aria-labelledby="match-h">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            <FranchiseBadge short={o.short} primary={o.color} size="lg" />
            <div>
              <p className="eyebrow">Match Centre · Match {fixture.matchNo} · {fixture.venue === "home" ? "Home" : "Away"} · {PITCH_LABELS[fixture.pitch].label} pitch</p>
              <h1 id="match-h" className="font-heading text-xl font-bold sm:text-2xl">
                {campaign.teamName} vs {o.name} <span className="text-gold">{o.season}</span>
              </h1>
              <p className={`mt-1 text-sm font-semibold ${won ? "text-victory" : "text-error"}`}>
                {won ? campaign.teamName : o.name} won {r.margin}
              </p>
              <p className="text-xs text-muted-foreground">
                Toss: {nameOf(r.toss.winner)} chose to {r.toss.decision} first
                {r.superOver && ` · Super Over ${r.superOver.aRuns}/${r.superOver.aWickets} v ${r.superOver.bRuns}/${r.superOver.bWickets}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-gold/30 bg-gold/[0.06] px-4 py-3">
            <Award className="size-7 shrink-0 text-gold" aria-hidden="true" />
            <div>
              <p className="eyebrow text-gold/90">Player of the Match</p>
              <p className="font-heading font-bold">{r.playerOfMatch.name}</p>
              <p className="tnum text-xs text-muted-foreground">{r.playerOfMatch.summary} · {nameOf(r.playerOfMatch.side)}</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {r.innings.map((inn, i) => (
          <InningsScorecard key={i} innings={inn} title={nameOf(inn.battingSide)} color={colorOf(inn.battingSide)} />
        ))}
        <WormChart result={r} nameA={campaign.teamName} nameB={o.name} colorB={o.color} />
        <ManhattanChart result={r} nameA={campaign.teamName} nameB={o.name} colorB={o.color} />
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-[1fr_auto]">
        <Disclaimer />
        <p className="tnum self-end text-xs text-muted-foreground">Seed {r.seed} · engine {r.engineVersion}</p>
      </div>
    </>
  );
}
