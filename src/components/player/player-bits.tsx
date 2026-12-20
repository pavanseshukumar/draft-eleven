import { Globe2, ShieldQuestion } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Player } from "@/domain/types";
import { cn } from "@/lib/utils";

/** Neutral initials avatar — no player photos are shipped without usage rights. */
export function PlayerAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .filter((c) => /[A-Za-z]/.test(c))
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-gold/25 bg-secondary font-heading text-xs font-bold text-gold-soft",
        className,
      )}
    >
      {initials}
    </span>
  );
}

export function OverseasBadge({ player }: { player: Player }) {
  if (player.overseas === "overseas") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1 border-[#6fa8c9]/40 text-[#9cc6df]">
            <Globe2 className="size-3" aria-hidden="true" />
            Overseas
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          {player.country ?? "Overseas"} · {player.nationalityVerified ? "from international appearances" : "curated, unverified"}
        </TooltipContent>
      </Tooltip>
    );
  }
  if (player.overseas === "uncapped") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1 text-muted-foreground">
            <ShieldQuestion className="size-3" aria-hidden="true" />
            Uncapped
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          No international record in the source data, so nationality is unverified. Uncapped players do not count towards the
          overseas limit.
        </TooltipContent>
      </Tooltip>
    );
  }
  return null;
}
