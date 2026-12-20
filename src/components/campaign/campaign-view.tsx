"use client";

import { Crown, Flag, MapPin, Play, Trophy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { FranchiseBadge } from "@/components/brand/franchise-badge";
import { useGame } from "@/components/game/game-provider";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, RatingBar, Stat } from "@/components/shared/stat";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { campaignRecord, nextFixture, type Campaign, type Fixture } from "@/domain/campaign/campaign";
import { RULES } from "@/domain/config/game-config";
import { teamStrength } from "@/domain/rating/rating";
import { PITCH_LABELS, type MatchResult } from "@/domain/simulation/types";
import { validateTeam } from "@/domain/team/validation";
import { CampaignTimeline } from "./timeline";
import { MatchPlayback } from "./match-playback";
import { Disclaimer } from "./disclaimer";

const STATUS: Record<Campaign["status"], { label: string; tone: string }> = {
  "in-progress": { label: "In progress", tone: "border-gold/40 text-gold" },
  perfect: { label: "Perfect 14", tone: "border-victory/50 text-victory" },
  ended: { label: "Perfect run ended", tone: "border-error/50 text-error" },
  abandoned: { label: "Abandoned", tone: "text-muted-foreground" },
};

export function CampaignView() {
  const game = useGame();
  const [playing, setPlaying] = useState<{ result: MatchResult; matchNo: number } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!game.ready) return <PageSkeleton />;
  const state = game.state!;
  const campaign = game.campaign ?? [...state.campaigns].reverse().find((c) => c.status !== "abandoned") ?? null;
  const draft = game.draft;

  if (!campaign) {
    const ready = draft?.status === "complete" && validateTeam(draft.selections).valid;
    return (
      <>
        <PageHeader eyebrow="Campaign" title="The 14-match league" />
        <EmptyState
          icon={<Trophy className="size-10" />}
          title={ready ? "Your XI is ready" : "Complete your XI to unlock the league"}
          action={
            <Button asChild size="lg">
              <Link href={ready ? "/xi" : "/draft"}>{ready ? "Review XI and start" : "Go to the Draft Room"}</Link>
            </Button>
          }
        >
          Fill all eleven positions and pass team validation. Then face fourteen historical IPL sides — win them all for the
          Perfect 14.
        </EmptyState>
      </>
    );
  }

  // While a result is being played back, show the campaign as it was before that match (no spoilers).
  const view: Campaign = playing
    ? {
        ...campaign,
        status: "in-progress",
        fixtures: campaign.fixtures.map((f) =>
          f.matchNo === playing.matchNo || f.status === "not-played" ? { ...f, status: "upcoming", result: null } : f,
        ),
      }
    : campaign;
  const rec = campaignRecord(view);
  const next = playing ? null : nextFixture(campaign);
  const playingFixture = playing ? campaign.fixtures.find((f) => f.matchNo === playing.matchNo)! : null;

  const play = async () => {
    setBusy(true);
    try {
      const before = nextFixture(campaign)!;
      const updated = await game.playMatch();
      const f = updated.fixtures.find((x) => x.matchNo === before.matchNo)!;
      setPlaying({ result: f.result!, matchNo: f.matchNo });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Simulation failed");
    } finally {
      setBusy(false);
    }
  };

  const finishPlayback = () => {
    if (!playing) return;
    const f = campaign.fixtures.find((x) => x.matchNo === playing.matchNo)!;
    if (f.status === "won") toast.success(`Won match ${f.matchNo} ${f.result!.margin}`, { description: `vs ${f.opponent.name} ${f.opponent.season}` });
    else toast.error(`Lost match ${f.matchNo} ${f.result!.margin.replace("by", "— beaten by")}`, { description: "The perfect run is over." });
    setPlaying(null);
  };

  return (
    <>
      <PageHeader
        eyebrow="Campaign"
        title={campaign.teamName}
        description="Fourteen league matches against historical IPL sides. Every match must be won."
        actions={
          <>
            <Badge variant="outline" className={STATUS[view.status].tone}>{STATUS[view.status].label}</Badge>
            {view.status === "in-progress" && !playing && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm"><Flag /> Abandon</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Abandon this campaign?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Results so far are kept in your history, but the campaign cannot be resumed.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep playing</AlertDialogCancel>
                    <AlertDialogAction onClick={() => game.endCampaign()}>Abandon campaign</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </>
        }
      />

      <dl className="surface mb-5 grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
        <Stat label="Record" value={`${rec.wins}–${rec.losses}`} tone={rec.losses ? "bad" : "gold"} />
        <Stat label="Winning streak" value={rec.streak} tone={rec.streak >= 5 ? "good" : "default"} />
        <Stat label="Played" value={`${rec.played}/${RULES.campaignMatches}`} />
        <Stat label="To Perfect 14" value={view.status === "perfect" ? "Done" : view.status === "in-progress" ? RULES.campaignMatches - rec.wins : "—"} />
      </dl>

      <div className="mb-5">
        <CampaignTimeline campaign={view} next={playing ? view.fixtures.find((f) => f.matchNo === playing.matchNo)! : next} />
      </div>

      {view.status === "perfect" && (
        <div className="surface mb-5 flex flex-col items-center gap-3 border-victory/40 bg-gradient-to-b from-victory/10 to-transparent px-6 py-10 text-center">
          <Crown className="size-12 text-gold" aria-hidden="true" />
          <h2 className="font-heading text-2xl font-extrabold">Perfect 14 Champion</h2>
          <p className="max-w-lg text-sm text-muted-foreground">
            Fourteen matches, fourteen wins. {campaign.teamName} conquered the league — a rare feat in a simulation built on real
            historical numbers.
          </p>
          <Button asChild><Link href="/achievements">View achievements</Link></Button>
        </div>
      )}
      {view.status === "ended" && (
        <div className="surface mb-5 flex flex-col gap-3 border-error/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-heading font-bold">The perfect run ended in match {rec.played}</p>
            <p className="text-sm text-muted-foreground">
              {rec.wins} straight win{rec.wins === 1 ? "" : "s"} before the defeat. Draft a new XI and go again.
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline"><Link href={`/match/${campaign.id}/${rec.played}`}>View scorecard</Link></Button>
            <Button asChild><Link href="/draft">New draft</Link></Button>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {playing && playingFixture ? (
            <MatchPlayback result={playing.result} teamA={campaign.teamName} teamB={playingFixture.opponent.name} onDone={finishPlayback} />
          ) : (
            next && <MatchPreview campaign={campaign} fixture={next} onPlay={play} busy={busy} />
          )}
          <ResultsList campaign={view} />
        </div>
        <aside>
          <Disclaimer />
        </aside>
      </div>
    </>
  );
}

function MatchPreview({ campaign, fixture, onPlay, busy }: { campaign: Campaign; fixture: Fixture; onPlay: () => void; busy: boolean }) {
  const mine = teamStrength(campaign.xi.map((s) => s.player));
  const theirs = fixture.opponent.strength;
  const o = fixture.opponent;
  return (
    <section aria-labelledby="preview-h" className="surface overflow-hidden" style={{ boxShadow: `inset 3px 0 0 0 ${o.color}` }}>
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <FranchiseBadge short={o.short} primary={o.color} size="lg" />
          <div>
            <p className="eyebrow">Match {fixture.matchNo} of {RULES.campaignMatches} · Up next</p>
            <h2 id="preview-h" className="font-heading text-xl font-bold">
              vs {o.name} <span className="tnum text-gold">{o.season}</span>
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <span>Real {o.season} league record: {o.record.wins}–{o.record.matches - o.record.wins}</span>
              <span className="inline-flex items-center gap-1"><MapPin className="size-3" aria-hidden="true" />{fixture.venue === "home" ? "Home" : "Away"}</span>
              <span title={PITCH_LABELS[fixture.pitch].note}>Pitch: {PITCH_LABELS[fixture.pitch].label}</span>
            </p>
          </div>
        </div>
        <Button size="lg" onClick={onPlay} disabled={busy} className="h-12 px-7 font-heading font-extrabold tracking-wider">
          <Play /> {busy ? "Simulating…" : "Play match"}
        </Button>
      </div>
      <div className="grid gap-6 border-t border-border p-5 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-semibold">{campaign.teamName}</p>
          <div className="space-y-1.5">
            <RatingBar label="Bat" value={mine.batting} />
            <RatingBar label="Bowl" value={mine.bowling} tone="blue" />
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold">{o.name} {o.season} (best XI)</p>
          <div className="space-y-1.5">
            <RatingBar label="Bat" value={theirs.batting} />
            <RatingBar label="Bowl" value={theirs.bowling} tone="blue" />
          </div>
        </div>
      </div>
      <details className="border-t border-border px-5 py-3 text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground">Opponent XI</summary>
        <ol className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
          {o.players.map((p, i) => (
            <li key={p.key} className="flex gap-2">
              <span className="tnum w-4 text-right text-muted-foreground">{i + 1}</span>
              {p.player.fullName ?? p.player.name}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}

function ResultsList({ campaign }: { campaign: Campaign }) {
  const played = campaign.fixtures.filter((f) => f.result).reverse();
  if (!played.length) return null;
  return (
    <section aria-labelledby="results-h" className="surface overflow-hidden">
      <h2 id="results-h" className="border-b border-border px-5 py-3 font-heading text-sm font-bold">Results</h2>
      <ul className="divide-y divide-border">
        {played.map((f) => {
          const r = f.result!;
          const [a, b] = r.innings;
          const won = f.status === "won";
          return (
            <li key={f.matchNo}>
              <Link href={`/match/${campaign.id}/${f.matchNo}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-muted/40">
                <span className={`tnum flex size-8 shrink-0 items-center justify-center rounded-md text-xs font-bold ${won ? "bg-victory/15 text-victory" : "bg-error/15 text-error"}`}>
                  {won ? "W" : "L"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    M{f.matchNo} · vs {f.opponent.name} {f.opponent.season}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {won ? campaign.teamName : f.opponent.name} won {r.margin} · PoM {r.playerOfMatch.name}
                  </p>
                </div>
                <span className="tnum hidden text-right text-xs text-muted-foreground sm:block">
                  {a.runs}/{a.wickets} · {b.runs}/{b.wickets}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
