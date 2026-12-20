"use client";

import { motion } from "framer-motion";
import { Dices, Play, Swords } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { POSITIONS } from "@/domain/config/game-config";
import { teamStrength } from "@/domain/rating/rating";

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

  const completed = (state?.drafts ?? [])
    .filter((d) => d.status === "complete")
    .map((d) => ({ draft: d, rating: teamStrength(d.selections.map((s) => s.player)).overall }));
  const best = completed.reduce((m, c) => Math.max(m, c.rating), 0);
  const recent = [...completed].reverse();

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-xl border border-border bg-[linear-gradient(135deg,var(--navy-raised)_0%,var(--navy)_60%)] px-5 py-8 sm:px-10 sm:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 size-[420px] rounded-full border border-gold/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -top-10 -right-10 size-[260px] rounded-full border border-dashed border-gold/10" />
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="relative max-w-2xl">
          <p className="eyebrow mb-4 text-gold">Historical IPL strategy</p>
          <h1 className="font-heading text-[2.25rem] leading-[1.05] font-extrabold sm:text-6xl">
            Build your XI.
            <br />
            <span className="text-gold">Chase the top rating.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm text-muted-foreground sm:mt-5 sm:text-base">
            Eleven players, eleven positions. Roll a real IPL franchise and season, draft a player who actually played for
            them, and fill every position. Your XI gets a final team rating from its batting, bowling and balance.
          </p>
          <div className="mt-6 grid grid-cols-2 gap-2 sm:mt-8 sm:flex sm:flex-wrap sm:gap-3">
            {inProgress ? (
              <>
                <Button asChild size="lg" className="col-span-2 h-12 px-6 font-semibold">
                  <Link href="/draft"><Play /> Continue draft · {draft!.selections.length}/{POSITIONS.length}</Link>
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="lg" variant="outline" className="h-12 px-4 sm:px-6">Start new draft</Button>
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
              <Button size="lg" className="col-span-2 h-12 px-6 font-semibold" onClick={startNew} disabled={!game.ready}>
                <Dices /> Start new draft
              </Button>
            )}
            <Button asChild size="lg" variant="outline" className="h-12 px-4 sm:px-6">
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
          { n: "03", t: "Rate", d: "Fill all eleven positions to lock in your final team rating out of 99." },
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
          <dl className="surface grid grid-cols-2 gap-4 p-5 sm:grid-cols-3">
            <Stat label="Best team rating" value={completed.length ? best : "—"} tone="gold" />
            <Stat label="Completed XIs" value={completed.length} />
            <Stat label="Drafts started" value={state.drafts.length} />
          </dl>
        )}
      </section>

      <section aria-labelledby="prev-h">
        <h2 id="prev-h" className="mb-3 font-heading text-lg font-bold">Completed XIs</h2>
        {!state ? (
          <Skeleton className="h-40" />
        ) : recent.length === 0 ? (
          <p className="surface px-5 py-8 text-sm text-muted-foreground">
            No completed XIs yet. Fill all eleven positions to get a final team rating.
          </p>
        ) : (
          <ul className="surface divide-y divide-border">
            {recent.slice(0, 5).map(({ draft: d, rating }) => (
              <li key={d.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {new Date(d.updatedAt).toLocaleDateString()} · {d.rolls.length} rolls
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {d.selections.map((x) => x.player.player.name).join(", ")}
                  </p>
                </div>
                <span className="tnum font-heading text-lg font-bold text-gold">{rating}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-muted-foreground">
        {datasetLine}{" "}
        <Link href="/data" className="text-gold underline-offset-4 hover:underline">Sources & methodology</Link>
      </p>
    </div>
  );
}
