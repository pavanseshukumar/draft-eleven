"use client";

import { Swords } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { POSITIONS, RULES } from "@/domain/config/game-config";
import { MAX_NAME_LENGTH, sideForSlot, type SideIndex } from "@/domain/duel/duel";
import { cn } from "@/lib/utils";
import { SIDE_TONE } from "./side-tone";

export function DuelSetup({
  initialNames = ["", ""],
  onStart,
  onCancel,
}: {
  initialNames?: [string, string];
  onStart: (names: [string, string]) => void;
  onCancel?: () => void;
}) {
  const [names, setNames] = useState<[string, string]>(initialNames);
  const label = (i: SideIndex) => names[i].trim() || `Player ${i + 1}`;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form
        className="surface space-y-6 p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          onStart(names);
        }}
      >
        <div>
          <h2 className="font-heading text-lg font-bold">Who&apos;s playing?</h2>
          <p className="mt-1 text-sm text-muted-foreground">Two players, one device. Pass it across after every pick.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {([0, 1] as const).map((i) => (
            <label key={i} className="block space-y-1.5">
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className={cn("size-2 rounded-full", SIDE_TONE[i].dot)} aria-hidden="true" />
                {i === 0 ? "Picks first" : "Picks second"}
              </span>
              <Input
                value={names[i]}
                maxLength={MAX_NAME_LENGTH}
                placeholder={`Player ${i + 1}`}
                autoComplete="off"
                onChange={(e) => {
                  const next = [...names] as [string, string];
                  next[i] = e.target.value;
                  setNames(next);
                }}
              />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg">
            <Swords /> Start the draft
          </Button>
          {onCancel && (
            <Button type="button" variant="ghost" size="lg" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>

      <aside className="surface space-y-4 p-5 text-sm" aria-label="How a 1v1 works">
        <h2 className="font-heading font-bold">How it works</h2>
        <div>
          <p className="eyebrow mb-2">Snake order</p>
          <ol className="flex flex-wrap gap-1.5" aria-label="First eight picks">
            {Array.from({ length: 8 }, (_, slot) => {
              const side = sideForSlot(slot);
              return (
                <li key={slot} className={cn("rounded border px-2 py-1 text-xs font-semibold", SIDE_TONE[side].ring, SIDE_TONE[side].text)}>
                  {label(side)}
                </li>
              );
            })}
            <li className="px-1 py-1 text-xs text-muted-foreground">…</li>
          </ol>
        </div>
        <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
          <li>On your turn, ROLL a franchise and a season, then draft one player who played for them that year.</li>
          <li>Each of you fills your own {POSITIONS.length} positions. Players must be eligible for the position they fill.</li>
          <li>Once a player is drafted (in any season), they&apos;re off the board for both of you.</li>
          <li>
            Max {RULES.maxOverseas} overseas each. You can skip only when nobody fits, and each of you has {RULES.maxRolls} rolls.
          </li>
          <li>
            Don&apos;t like a roll? Each of you has {RULES.maxRerolls} rerolls per draft. A reroll keeps your turn and doesn&apos;t use
            up a roll.
          </li>
          <li>When both XIs are complete, the higher team rating wins.</li>
        </ul>
      </aside>
    </div>
  );
}
