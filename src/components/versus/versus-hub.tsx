"use client";

import { ChevronRight, Grid3x3, Layers, ListOrdered, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { duelStore, noughtsStore, trumpStore } from "@/persistence/duel-store";
import { currentMatch, type MatchStore, type StoredMatch } from "@/persistence/match-store";

/** True when this browser has an unfinished match in the store. */
function useUnfinished<T extends StoredMatch>(store: MatchStore<T>) {
  const matches = useSyncExternalStore(store.subscribe, store.getAll, store.getServer);
  return matches !== null && currentMatch(matches)?.status === "in-progress";
}

export function VersusHub() {
  const games: { href: string; icon: LucideIcon; name: string; players: string; text: string; unfinished: boolean }[] = [
    {
      href: "/duel",
      icon: ListOrdered,
      name: "Snake Draft",
      players: "2 to 6 players",
      text: "Take turns rolling teams and drafting players. The strongest XI wins.",
      unfinished: useUnfinished(duelStore),
    },
    {
      href: "/versus/trumps",
      icon: Layers,
      name: "Trump Cards",
      players: "2 to 4 players",
      text: "Call a stat from your card. The best number takes the point.",
      unfinished: useUnfinished(trumpStore),
    },
    {
      href: "/versus/noughts",
      icon: Grid3x3,
      name: "Noughts & Crosses",
      players: "2 players",
      text: "Name a cricketer who fits the row and the column. Three in a row wins.",
      unfinished: useUnfinished(noughtsStore),
    },
  ];
  return (
    <>
      <PageHeader eyebrow="Head to head" title="Versus" description="Games for people sharing one device, all played with real IPL, ODI, Test and T20 records." />
      <ul className="grid gap-3 md:grid-cols-3">
        {games.map((g) => (
          <li key={g.href}>
            <Link href={g.href} className="surface flex h-full items-start gap-4 p-5 transition-colors hover:border-gold/50 hover:bg-accent md:flex-col">
              <g.icon className="size-8 shrink-0 text-gold" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-lg font-bold">{g.name}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{g.text}</span>
                <span className="mt-3 block text-xs font-semibold text-muted-foreground">
                  {g.players}
                  {g.unfinished && <span className="text-gold"> · Match in progress</span>}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 self-center text-muted-foreground md:hidden" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
