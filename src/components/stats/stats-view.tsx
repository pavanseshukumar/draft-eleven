"use client";

import { BarChart3 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useGame } from "@/components/game/game-provider";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, Stat } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { bestStreak } from "@/domain/achievements/achievements";
import { campaignRecord } from "@/domain/campaign/campaign";
import { POSITIONS } from "@/domain/config/game-config";
import { campaignPlayerStats, campaignTeamStats } from "@/domain/stats/campaign-stats";
import { displayName } from "@/domain/types";
import { economy, num, oversFromBalls, strikeRate } from "@/lib/format";

const AXIS = { stroke: "#a3b2bb", fontSize: 11 };

export function StatsView() {
  const game = useGame();
  const campaigns = useMemo(() => [...(game.state?.campaigns ?? [])].reverse(), [game.state]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!game.ready) return <PageSkeleton />;
  const state = game.state!;
  const campaign = campaigns.find((c) => c.id === selectedId) ?? campaigns[0] ?? null;
  const allMatches = state.campaigns.flatMap((c) => c.fixtures.filter((f) => f.result));
  const wins = allMatches.filter((f) => f.status === "won").length;

  return (
    <>
      <PageHeader
        eyebrow="Statistics"
        title="Campaign statistics"
        description="Simulated performances of your drafted XIs, plus your full draft history."
        actions={
          campaigns.length > 1 && (
            <Select value={campaign?.id} onValueChange={setSelectedId}>
              <SelectTrigger className="w-64" aria-label="Choose campaign"><SelectValue /></SelectTrigger>
              <SelectContent>
                {campaigns.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.teamName} · {new Date(c.createdAt).toLocaleDateString()} · {campaignRecord(c).wins}–{campaignRecord(c).losses}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        }
      />

      <dl className="surface mb-5 grid grid-cols-2 gap-4 p-4 sm:grid-cols-5">
        <Stat label="Drafts" value={state.drafts.length} />
        <Stat label="Campaigns" value={state.campaigns.length} />
        <Stat label="Matches played" value={allMatches.length} />
        <Stat label="Win rate" value={allMatches.length ? `${Math.round((wins / allMatches.length) * 100)}%` : "—"} />
        <Stat label="Best streak" value={bestStreak(state.campaigns)} tone="gold" />
      </dl>

      <Tabs defaultValue={campaign ? "batting" : "drafts"}>
        <TabsList className="mb-4">
          <TabsTrigger value="batting" disabled={!campaign}>Batting</TabsTrigger>
          <TabsTrigger value="bowling" disabled={!campaign}>Bowling</TabsTrigger>
          <TabsTrigger value="contribution" disabled={!campaign}>Contribution</TabsTrigger>
          <TabsTrigger value="drafts">Draft history</TabsTrigger>
        </TabsList>

        {campaign ? (
          <CampaignTabs campaignId={campaign.id} />
        ) : (
          <>
            {["batting", "bowling", "contribution"].map((v) => (
              <TabsContent key={v} value={v}>
                <EmptyState icon={<BarChart3 className="size-10" />} title="No campaign yet" action={<Button asChild><Link href="/xi">Go to My XI</Link></Button>}>
                  Play a campaign to see simulated batting and bowling statistics.
                </EmptyState>
              </TabsContent>
            ))}
          </>
        )}

        <TabsContent value="drafts">
          <DraftHistory />
        </TabsContent>
      </Tabs>
    </>
  );
}

function CampaignTabs({ campaignId }: { campaignId: string }) {
  const { state } = useGame();
  const campaign = state!.campaigns.find((c) => c.id === campaignId)!;
  const lines = campaignPlayerStats(campaign);
  const team = campaignTeamStats(campaign);
  const posLabel = (id: string) => POSITIONS.find((p) => p.id === id)?.label ?? id;
  const contribution = lines
    .map((l) => ({ name: l.name.split(" ").slice(-1)[0], runs: l.runs, wicketRuns: l.wickets * 20 }))
    .sort((a, b) => b.runs + b.wicketRuns - (a.runs + a.wicketRuns));

  return (
    <>
      <TabsContent value="batting" className="space-y-5">
        <dl className="surface grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
          <Stat label="Avg score" value={num(team.avgScored, 0)} />
          <Stat label="Avg conceded" value={num(team.avgConceded, 0)} />
          <Stat label="Highest total" value={num(team.highest)} />
          <Stat label="Lowest total" value={num(team.lowest)} />
        </dl>
        <div className="surface overflow-x-auto">
          <table className="tnum w-full text-sm">
            <caption className="sr-only">Team batting</caption>
            <thead>
              <tr className="text-left text-[0.68rem] tracking-wider text-muted-foreground uppercase">
                {["Player", "Inns", "Runs", "Balls", "Avg", "SR", "HS", "4s", "6s", "PoM"].map((h, i) => (
                  <th key={h} scope="col" className={`px-3 py-2 font-medium ${i ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...lines].sort((a, b) => b.runs - a.runs).map((l) => (
                <tr key={l.playerId} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 text-left">
                    <div className="font-semibold">{l.name}</div>
                    <div className="text-xs font-normal text-muted-foreground">{posLabel(l.positionId)}</div>
                  </th>
                  <td className="px-3 text-right">{l.innings}</td>
                  <td className="px-3 text-right font-semibold">{l.runs}</td>
                  <td className="px-3 text-right">{l.balls}</td>
                  <td className="px-3 text-right">{num(l.outs ? l.runs / l.outs : null, 1)}</td>
                  <td className="px-3 text-right">{num(strikeRate(l.runs, l.balls), 1)}</td>
                  <td className="px-3 text-right">{l.innings ? l.high : "—"}</td>
                  <td className="px-3 text-right">{l.fours}</td>
                  <td className="px-3 text-right">{l.sixes}</td>
                  <td className="px-3 text-right">{l.playerOfMatch}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TabsContent>

      <TabsContent value="bowling">
        <div className="surface overflow-x-auto">
          <table className="tnum w-full text-sm">
            <caption className="sr-only">Team bowling</caption>
            <thead>
              <tr className="text-left text-[0.68rem] tracking-wider text-muted-foreground uppercase">
                {["Player", "Overs", "Runs", "Wkts", "Avg", "Econ", "SR", "Ct", "St"].map((h, i) => (
                  <th key={h} scope="col" className={`px-3 py-2 font-medium ${i ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...lines].sort((a, b) => b.wickets - a.wickets || b.ballsBowled - a.ballsBowled).map((l) => (
                <tr key={l.playerId} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 text-left font-semibold">{l.name}</th>
                  <td className="px-3 text-right">{l.ballsBowled ? oversFromBalls(l.ballsBowled) : "—"}</td>
                  <td className="px-3 text-right">{l.ballsBowled ? l.runsConceded : "—"}</td>
                  <td className="px-3 text-right font-semibold">{l.ballsBowled ? l.wickets : "—"}</td>
                  <td className="px-3 text-right">{num(l.wickets ? l.runsConceded / l.wickets : null, 1)}</td>
                  <td className="px-3 text-right">{num(economy(l.runsConceded, l.ballsBowled), 2)}</td>
                  <td className="px-3 text-right">{num(l.wickets ? l.ballsBowled / l.wickets : null, 1)}</td>
                  <td className="px-3 text-right">{l.catches}</td>
                  <td className="px-3 text-right">{l.stumpings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TabsContent>

      <TabsContent value="contribution">
        <figure className="surface p-4">
          <figcaption className="mb-1 font-heading text-sm font-bold">Player contribution</figcaption>
          <p className="mb-3 text-xs text-muted-foreground">Runs scored, plus wickets valued at 20 runs each.</p>
          <div className="h-72" role="img" aria-label="Stacked bar chart of runs and wicket value per player">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={contribution} margin={{ top: 5, right: 10, bottom: 0, left: -10 }}>
                <CartesianGrid stroke="rgb(245 240 231 / 0.06)" vertical={false} />
                <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} interval={0} angle={-30} textAnchor="end" height={50} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: "#172a37", border: "1px solid rgb(245 240 231 / 0.12)", borderRadius: 6, fontSize: 12 }} cursor={{ fill: "rgb(245 240 231 / 0.04)" }} />
                <Bar dataKey="runs" name="Runs" stackId="a" fill="#d6ad68" isAnimationActive={false} />
                <Bar dataKey="wicketRuns" name="Wicket value" stackId="a" fill="#6fa8c9" radius={[2, 2, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </TabsContent>
    </>
  );
}

function DraftHistory() {
  const { state } = useGame();
  const drafts = [...state!.drafts].reverse();
  if (!drafts.length) {
    return <EmptyState title="No drafts yet" action={<Button asChild><Link href="/draft">Start drafting</Link></Button>} />;
  }
  return (
    <div className="space-y-4">
      {drafts.map((d) => (
        <details key={d.id} className="surface group" open={d === drafts[0]}>
          <summary className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <span className="font-semibold">
              Draft · {new Date(d.createdAt).toLocaleString()}
            </span>
            <span className="tnum text-xs text-muted-foreground">
              {d.status} · {d.selections.length}/11 · {d.rolls.length} rolls · {d.rolls.filter((r) => r.resolution?.type === "skipped").length} skipped
            </span>
          </summary>
          <div className="overflow-x-auto border-t border-border">
            <table className="tnum w-full text-sm">
              <thead>
                <tr className="text-left text-[0.68rem] tracking-wider text-muted-foreground uppercase">
                  <th scope="col" className="px-4 py-2 font-medium">#</th>
                  <th scope="col" className="px-2 py-2 font-medium">Roll</th>
                  <th scope="col" className="px-2 py-2 font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {d.rolls.map((r) => {
                  const sel = d.selections.find((s) => s.rollIndex === r.index);
                  return (
                    <tr key={r.index} className="border-t border-border">
                      <td className="px-4 py-1.5 text-muted-foreground">{r.index + 1}</td>
                      <td className="px-2">{r.teamName} <span className="text-gold">{r.season}</span></td>
                      <td className="px-2 text-xs">
                        {r.resolution === null
                          ? "Pending"
                          : r.resolution.type === "skipped"
                            ? `Skipped — ${r.resolution.reason}`
                            : sel
                              ? `${displayName(sel.player.player)} → ${POSITIONS.find((p) => p.id === sel.positionId)?.label}`
                              : "Selected"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </div>
  );
}
