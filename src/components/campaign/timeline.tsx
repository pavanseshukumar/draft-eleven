import { Check, Lock, Minus, X } from "lucide-react";
import Link from "next/link";
import type { Campaign, Fixture } from "@/domain/campaign/campaign";
import { cn } from "@/lib/utils";

function nodeState(c: Campaign, f: Fixture, next: Fixture | null) {
  if (f.status === "won") return "won";
  if (f.status === "lost") return "lost";
  if (f.status === "not-played") return "not-played";
  if (next && f.matchNo === next.matchNo) return "next";
  return "upcoming";
}

export function CampaignTimeline({ campaign, next }: { campaign: Campaign; next: Fixture | null }) {
  return (
    <nav aria-label="14-match campaign" className="surface overflow-x-auto p-4 sm:p-5">
      <ol className="flex min-w-[720px] items-start">
        {campaign.fixtures.map((f, i) => {
          const s = nodeState(campaign, f, next);
          const href = f.result ? `/match/${campaign.id}/${f.matchNo}` : undefined;
          const label = `Match ${f.matchNo} vs ${f.opponent.name} ${f.opponent.season}: ${
            { won: "won", lost: "lost", "not-played": "not played", next: "up next", upcoming: "upcoming" }[s]
          }`;
          const dot = (
            <span
              className={cn(
                "relative z-10 flex size-9 items-center justify-center rounded-full border text-xs font-bold transition-colors",
                s === "won" && "border-victory bg-victory text-navy",
                s === "lost" && "border-error bg-error text-ivory",
                s === "next" && "border-gold bg-gold/15 text-gold ring-4 ring-gold/15",
                s === "upcoming" && "border-border bg-card text-muted-foreground",
                s === "not-played" && "border-border bg-card text-muted-foreground/50",
              )}
            >
              {s === "won" ? <Check className="size-4" /> : s === "lost" ? <X className="size-4" /> : s === "not-played" ? <Minus className="size-4" /> : f.matchNo}
            </span>
          );
          return (
            <li key={f.matchNo} className="relative flex flex-1 flex-col items-center gap-2">
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-[18px] right-1/2 h-0.5 w-full",
                    campaign.fixtures[i - 1].status === "won" ? "bg-victory/60" : "bg-border",
                  )}
                />
              )}
              {href ? (
                <Link href={href} aria-label={label} className="rounded-full">
                  {dot}
                </Link>
              ) : (
                <span aria-label={label} role="img">{dot}</span>
              )}
              <span className={cn("text-center text-[0.65rem] leading-tight", s === "next" ? "font-semibold text-foreground" : "text-muted-foreground")}>
                {f.opponent.short}
                <br />
                <span className="tnum">{f.opponent.season}</span>
              </span>
              {s === "upcoming" && <Lock className="sr-only" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
