"use client";

import { Cloud, HardDrive } from "lucide-react";
import { useGame } from "@/components/game/game-provider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function StorageBadge() {
  const { storage } = useGame();
  const local = storage === "local";
  const Icon = local ? HardDrive : Cloud;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground">
          <Icon className="size-3.5" aria-hidden="true" />
          {local ? "Local save" : "Cloud save"}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {local
          ? "Demo mode: progress is saved in this browser. Configure Supabase to sync."
          : "Progress is saved to Supabase."}
      </TooltipContent>
    </Tooltip>
  );
}
