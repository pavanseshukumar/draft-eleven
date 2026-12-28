"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useAccount } from "@/components/auth/auth-provider";
import { AppScreen } from "@/components/layout/app-screen";
import { RowSkeletons } from "@/components/layout/screen";
import { Button } from "@/components/ui/button";
import { Chip, RowText, TAP_ROW } from "@/components/ui/row";
import { FORMATS } from "@/domain/config/formats";
import { GAMES, record, type HistoryEntry } from "@/domain/match/match";
import { cn } from "@/lib/utils";
import { useDeviceStore } from "@/persistence/device-store";
import { useHistory } from "@/persistence/history";
import { savesFor } from "@/persistence/saves";

const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

export function HistoryPage() {
  const { account } = useAccount();
  const { entries: saved, failed } = useHistory(account.uid);
  const waiting = useDeviceStore(savesFor(account.uid).outbox) ?? [];
  // A match just finished here shows at once, even if it has not reached the account yet.
  const entries = saved && [...waiting.filter((w) => !saved.some((e) => e.id === w.id)), ...saved].sort((a, b) => b.at.localeCompare(a.at));
  const { played, won } = record(entries ?? []);

  return (
    <AppScreen
      header={
        <>
          <h1 className="text-3xl">History</h1>
          {played > 0 && <p className="mt-2 text-lg">You&apos;ve won {won} of {played} party {played === 1 ? "match" : "matches"}.</p>}
        </>
      }
    >
      {failed && !entries ? (
        <p role="alert" className="py-5">Your history didn&apos;t load. Check your connection and reload the page.</p>
      ) : !entries ? (
        <RowSkeletons />
      ) : entries.length === 0 ? (
        <div className="py-5">
          <p className="mb-5 max-w-prose">Every match you finish is kept here, from parties and from games on one phone.</p>
          <Button asChild><Link href="/">Play your first match</Link></Button>
        </div>
      ) : (
        <ul>{entries.map((e) => <li key={e.id}><Entry entry={e} /></li>)}</ul>
      )}
    </AppScreen>
  );
}

function Entry({ entry }: { entry: HistoryEntry }) {
  const { me, players } = entry;
  const mine = me !== null ? players[me] : undefined;
  const won = mine?.rank === 1 && players.filter((p) => p.rank === 1).length === 1;
  const outcome = !mine ? null : won ? "Won" : mine.rank === 1 ? "Draw" : mine.rank === null ? "Out" : "Lost";
  return (
    <details className="group">
      <summary className={TAP_ROW}>
        <RowText
          name={entry.headline}
          note={`${GAMES[entry.game].name}, ${FORMATS[entry.format].label}. ${day.format(new Date(entry.at))}${entry.mode === "pass" ? ", on one phone" : ""}`}
        />
        {outcome && <Chip value={outcome} strong={won} />}
        <ChevronDown className="size-5 shrink-0 text-quiet transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="pt-3 pb-7">
        <p className="mb-3">{entry.detail}</p>
        <ol className="max-w-md">
          {players.map((p, i) => (
            <li key={i} className="flex justify-between gap-4 py-1">
              <span className={cn("min-w-0 truncate", i === me && "font-semibold")}>{p.name}{i === me && " (you)"}</span>
              <span className="tnum font-semibold">{p.score}</span>
            </li>
          ))}
        </ol>
        {entry.xis && (
          <div className="mt-4 grid grid-cols-2 gap-x-5 sm:gap-x-10">
            {entry.xis.map((xi, i) => (
              <section key={i} className="mt-4 min-w-0">
                <h3 className="mb-1 truncate font-semibold">{xi.name}&apos;s XI</h3>
                <ol>
                  {xi.picks.map((p, j) => (
                    <li key={j} className="flex justify-between gap-2 py-1 text-sm">
                      <span className="min-w-0"><span className="block truncate">{p.player}</span><span className="block text-xs text-quiet">{p.from}</span></span>
                      <span className="tnum">{p.rating}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
