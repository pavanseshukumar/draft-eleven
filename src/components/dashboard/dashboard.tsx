"use client";

import { motion } from "framer-motion";
import { ArrowRight, Dices, Play, Swords, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AchievementBadge } from "@/components/achievements/achievement-badge";
import { useGame } from "@/components/game/game-provider";
import { Stat } from "@/components/shared/stat";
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
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ACHIEVEMENTS, bestStreak } from "@/domain/achievements/achievements";
import { campaignRecord } from "@/domain/campaign/campaign";
import { POSITIONS } from "@/domain/config/game-config";

export function Dashboard({ datasetLine }: { datasetLine: string }) {
  const game = useGame();
  const router = useRouter();
  const state = game.state;
  const draft = game.draft;
  const inProgress = draft?.status === "in-progress";

  const startNew = async () => {
    await game.startDraft();
    router.push("/draft");
  };

  const unlocked = new Map(state?.achievements.map((a) => [a.id, a.unlockedAt]) ?? []);
  const campaigns = [...(state?.campaigns ?? [])].reverse();
  const perfect = state?.campaigns.filter((c) => c.status === "perfect").length ?? 0;

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-xl border border-border bg-[linear-gradient(135deg,#142430_0%,#101c25_60%)] px-6 py-12 sm:px-10 sm:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 size-[420px] rounded-full border border-gold/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -top-10 -right-10 size-[260px] rounded-full border border-dashed border-gold/10" />
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="relative max-w-2xl">
          <p className="eyebrow mb-4 text-gold">Historical IPL strategy</p>
          <h1 className="font-heading text-4xl leading-[1.05] font-extrabold sm:text-6xl">
            Build your XI.
            <br />
            <span className="text-gold">Conquer the league.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base text-muted-foreground">
            Eleven players. Fourteen matches. One perfect season. Roll a real IPL franchise and season, draft a player who
            actually played for them, and fill every position — then try to win all fourteen.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {inProgress ? (
              <>
                <Button asChild size="lg" className="h-12 px-6 font-semibold">
                  <Link href="/draft"><Play /> Continue draft · {draft!.selections.length}/{POSITIONS.length}</Link>
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="lg" variant="outline" className="h-12 px-6">Start new draft</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Abandon your current draft?</AlertDialogTitle>
                      <AlertDialogDescription>
                        You have {draft!.selections.length} of {POSITIONS.length} positions filled. Starting again abandons that
                        draft permanently.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep drafting</AlertDialogCancel>
                      <AlertDialogAction onClick={startNew}>Start new draft</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </>
            ) : (
              <Button size="lg" className="h-12 px-6 font-semibold" onClick={startNew} disabled={!game.ready}>
                <Dices /> Start new draft
              </Button>
            )}
            {game.campaign && (
              <Button asChild size="lg" variant="secondary" className="h-12 px-6">
                <Link href="/campaign"><Trophy /> Continue campaign</Link>
              </Button>
            )}
            <Button asChild size="lg" variant="outline" className="h-12 px-6">
              <Link href="/duel"><Swords /> Play 1v1</Link>
            </Button>
          </div>
        </motion.div>
      </section>

      <section aria-labelledby="how-h" className="grid gap-3 md:grid-cols-3">
        <h2 id="how-h" className="sr-only">How it works</h2>
        {[
          { n: "01", t: "Roll", d: "The roll gives you a franchise and a season — never a position." },
          { n: "02", t: "Draft", d: "Pick one player who played for that team that year, into an open position they qualify for." },
          { n: "03", t: "Conquer", d: "Take your XI through 14 simulated league matches. One loss ends the perfect run." },
        ].map((s) => (
          <div key={s.n} className="surface p-5">
            <p className="tnum font-heading text-sm font-bold text-gold">{s.n}</p>
            <p className="mt-2 font-heading text-lg font-bold">{s.t}</p>
            <p className="mt-1 text-sm text-muted-foreground">{s.d}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="record-h">
        <h2 id="record-h" className="mb-3 font-heading text-lg font-bold">Your record</h2>
        {!state ? (
          <Skeleton className="h-24" />
        ) : (
          <dl className="surface grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
            <Stat label="Best winning streak" value={bestStreak(state.campaigns)} tone="gold" />
            <Stat label="Perfect 14 titles" value={perfect} tone={perfect ? "good" : "default"} />
            <Stat label="Campaigns" value={state.campaigns.length} />
            <Stat label="Achievements" value={`${unlocked.size}/${ACHIEVEMENTS.length}`} />
          </dl>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="prev-h">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="prev-h" className="font-heading text-lg font-bold">Previous campaigns</h2>
            {campaigns.length > 0 && (
              <Link href="/stats" className="text-xs text-muted-foreground hover:text-foreground">All statistics →</Link>
            )}
          </div>
          {!state ? (
            <Skeleton className="h-40" />
          ) : campaigns.length === 0 ? (
            <p className="surface px-5 py-8 text-sm text-muted-foreground">
              No campaigns yet. Complete a draft to enter the league.
            </p>
          ) : (
            <ul className="surface divide-y divide-border">
              {campaigns.slice(0, 5).map((c) => {
                const r = campaignRecord(c);
                return (
                  <li key={c.id}>
                    <Link href="/stats" className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-muted/40">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{c.teamName}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(c.createdAt).toLocaleDateString()} · {c.status === "perfect" ? "Perfect 14" : c.status === "ended" ? `Ended in match ${r.played}` : c.status === "abandoned" ? "Abandoned" : "In progress"}
                        </p>
                      </div>
                      <span className="tnum font-heading text-lg font-bold">
                        {r.wins}–{r.losses}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="ach-h">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="ach-h" className="font-heading text-lg font-bold">Achievements</h2>
            <Link href="/achievements" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              Honours board <ArrowRight className="size-3" />
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {ACHIEVEMENTS.slice(0, 6).map((a) => (
              <AchievementBadge key={a.id} def={a} unlockedAt={unlocked.get(a.id)} compact />
            ))}
          </div>
        </section>
      </div>

      <p className="text-xs text-muted-foreground">
        {datasetLine}{" "}
        <Link href="/data" className="text-gold underline-offset-4 hover:underline">Sources & methodology</Link>
      </p>
    </div>
  );
}
