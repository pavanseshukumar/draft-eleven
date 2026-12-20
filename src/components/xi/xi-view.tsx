"use client";

import { Shield, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useGame } from "@/components/game/game-provider";
import { PlayerDetailSheet } from "@/components/player/player-detail-sheet";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { campaignForDraft } from "@/domain/game-state";
import { POSITIONS } from "@/domain/config/game-config";
import type { DraftSelection } from "@/domain/draft/draft";
import { roleProfile } from "@/domain/eligibility/eligibility";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { validateTeam } from "@/domain/team/validation";
import { displayName, type SeasonPlayer } from "@/domain/types";
import { num } from "@/lib/format";
import { Ground } from "./ground";
import { TeamSummary } from "./team-summary";

export function XIView() {
  const game = useGame();
  const router = useRouter();
  const [detail, setDetail] = useState<SeasonPlayer | null>(null);
  const [naming, setNaming] = useState(false);
  const [teamName, setTeamName] = useState("Draft XI");
  const [busy, setBusy] = useState(false);

  if (!game.ready) return <PageSkeleton />;
  const draft = game.draft;
  if (!draft) {
    return (
      <>
        <PageHeader eyebrow="My XI" title="Your Playing XI" />
        <EmptyState
          icon={<Shield className="size-10" />}
          title="No team yet"
          action={
            <Button asChild size="lg">
              <Link href="/draft">Go to the Draft Room</Link>
            </Button>
          }
        >
          Start a draft to fill the eleven positions in your XI.
        </EmptyState>
      </>
    );
  }

  const selections = draft.selections;
  const v = validateTeam(selections);
  const existing = game.state ? campaignForDraft(game.state, draft.id) : null;
  const ordered = POSITIONS.map((p) => selections.find((s) => s.positionId === p.id)).filter(Boolean) as DraftSelection[];

  const start = async () => {
    setBusy(true);
    try {
      await game.startCampaign(teamName.trim() || "Draft XI");
      router.push("/campaign");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start the campaign");
    } finally {
      setBusy(false);
      setNaming(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="My XI"
        title="Your Playing XI"
        description="Every position is locked once filled. Validation must pass before the league unlocks."
        actions={
          draft.status === "complete" && v.valid ? (
            existing ? (
              <Button asChild>
                <Link href="/campaign"><Trophy /> View campaign</Link>
              </Button>
            ) : (
              <Button onClick={() => setNaming(true)}>
                <Trophy /> Start the league
              </Button>
            )
          ) : (
            <Button asChild variant="outline">
              <Link href="/draft">Continue drafting</Link>
            </Button>
          )
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <Ground selections={selections} onOpen={(s) => setDetail(s.player)} />

          {ordered.length > 0 && (
            <section aria-labelledby="squad-h" className="surface overflow-hidden">
              <h2 id="squad-h" className="border-b border-border px-4 py-3 font-heading text-sm font-bold">Season statistics</h2>
              <div className="overflow-x-auto">
                <table className="tnum w-full text-sm">
                  <thead>
                    <tr className="text-left text-[0.68rem] tracking-wider text-muted-foreground uppercase">
                      <th scope="col" className="px-4 py-2 font-medium">Player</th>
                      <th scope="col" className="px-2 py-2 font-medium">Position</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">M</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Runs</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Avg</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">SR</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Wkts</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Econ</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Rtg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordered.map((s) => {
                      const sp = s.player;
                      return (
                        <tr key={s.positionId} className="border-t border-border hover:bg-muted/40">
                          <th scope="row" className="px-4 py-2 text-left font-normal">
                            <button className="text-left font-semibold hover:text-gold" onClick={() => setDetail(sp)}>
                              {displayName(sp.player)}
                            </button>
                            <div className="text-xs text-muted-foreground">
                              {sp.season.teamName} {sp.season.season} · {roleProfile(sp).primaryRole}
                            </div>
                          </th>
                          <td className="px-2 text-xs">{POSITIONS.find((p) => p.id === s.positionId)?.label}</td>
                          <td className="px-2 text-right">{sp.season.matches}</td>
                          <td className="px-2 text-right">{num(sp.season.bat.runs)}</td>
                          <td className="px-2 text-right">{num(sp.season.bat.avg, 1)}</td>
                          <td className="px-2 text-right">{num(sp.season.bat.sr, 1)}</td>
                          <td className="px-2 text-right">{sp.season.bowl.balls ? sp.season.bowl.wkts : "—"}</td>
                          <td className="px-2 text-right">{num(sp.season.bowl.econ, 2)}</td>
                          <td className="px-4 text-right font-semibold text-gold">{rateSeasonPlayer(sp).overall}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
        <aside aria-label="Team summary">
          <TeamSummary selections={selections} />
        </aside>
      </div>

      <PlayerDetailSheet sp={detail} open={!!detail} onOpenChange={(o) => !o && setDetail(null)} />

      <Dialog open={naming} onOpenChange={(o) => !busy && setNaming(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading">Enter the league</DialogTitle>
            <DialogDescription>
              Fourteen matches against historical IPL sides. Win every one to become a Perfect 14 Champion — a single defeat ends
              the perfect run. Your XI is locked for the campaign.
            </DialogDescription>
          </DialogHeader>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Team name</span>
            <Input value={teamName} maxLength={32} onChange={(e) => setTeamName(e.target.value)} />
          </label>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNaming(false)} disabled={busy}>Cancel</Button>
            <Button onClick={start} disabled={busy}>{busy ? "Generating fixtures…" : "Start campaign"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
