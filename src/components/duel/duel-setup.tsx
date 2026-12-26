"use client";

import { Swords } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { POSITIONS, RULES, VERSUS } from "@/domain/config/game-config";
import { MAX_NAME_LENGTH, sideForSlot } from "@/domain/duel/duel";
import { cn } from "@/lib/utils";
import { sideTone } from "./side-tone";

export interface DuelSetupValues {
  /** One per team, in first-round pick order. */
  names: string[];
  hideRatings: boolean;
}

const TEAM_COUNTS = Array.from({ length: VERSUS.maxTeams - VERSUS.minTeams + 1 }, (_, i) => VERSUS.minTeams + i);
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth"];

export function DuelSetup({
  initial,
  onStart,
  onCancel,
}: {
  initial?: DuelSetupValues;
  onStart: (values: DuelSetupValues) => void;
  onCancel?: () => void;
}) {
  const [count, setCount] = useState(initial?.names.length ?? VERSUS.minTeams);
  // Always holds the maximum, so names survive switching the number of teams down and up again.
  const [names, setNames] = useState(() => Array.from({ length: VERSUS.maxTeams }, (_, i) => initial?.names[i] ?? ""));
  const [hideRatings, setHideRatings] = useState(initial?.hideRatings ?? false);
  const label = (i: number) => names[i].trim() || `Player ${i + 1}`;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form
        className="surface space-y-6 p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          onStart({ names: names.slice(0, count), hideRatings });
        }}
      >
        <div>
          <h2 className="font-heading text-lg font-bold">Who&apos;s playing?</h2>
          <p className="mt-1 text-sm text-muted-foreground">Everyone shares one device. Pass it on when the turn changes.</p>
        </div>

        <div className="space-y-2">
          <p id="team-count" className="text-sm font-medium">Number of teams</p>
          <ToggleGroup
            type="single"
            variant="outline"
            value={String(count)}
            onValueChange={(v) => v && setCount(Number(v))}
            aria-labelledby="team-count"
          >
            {TEAM_COUNTS.map((n) => (
              <ToggleGroupItem
                key={n}
                value={String(n)}
                aria-label={`${n} teams`}
                className="tnum size-11 font-heading text-base font-bold data-[state=on]:border-gold data-[state=on]:bg-gold data-[state=on]:text-primary-foreground"
              >
                {n}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {names.slice(0, count).map((name, i) => (
            <label key={i} className="block space-y-1.5">
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className={cn("size-2 rounded-full", sideTone(i).dot)} aria-hidden="true" />
                Picks {ORDINALS[i]}
              </span>
              <Input
                value={name}
                maxLength={MAX_NAME_LENGTH}
                placeholder={`Player ${i + 1}`}
                autoComplete="off"
                onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
              />
            </label>
          ))}
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4">
          <input
            type="checkbox"
            checked={hideRatings}
            onChange={(e) => setHideRatings(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-gold"
          />
          <span>
            <span className="block text-sm font-medium">Hide ratings until the end</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">
              Draft on stats and memory. Player and team ratings stay hidden until every XI is in, then the final scores are
              revealed.
            </span>
          </span>
        </label>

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

      <aside className="surface space-y-4 p-5 text-sm" aria-label="How a versus draft works">
        <h2 className="font-heading font-bold">How it works</h2>
        <div>
          <p className="eyebrow mb-2">Snake order</p>
          <ol className="flex flex-wrap gap-1.5" aria-label="First picks">
            {Array.from({ length: Math.max(8, count * 2) }, (_, slot) => {
              const side = sideForSlot(slot, count);
              return (
                <li
                  key={slot}
                  className={cn("max-w-full truncate rounded border px-2 py-1 text-xs font-semibold", sideTone(side).ring, sideTone(side).text)}
                >
                  {label(side)}
                </li>
              );
            })}
            <li className="px-1 py-1 text-xs text-muted-foreground">…</li>
          </ol>
        </div>
        <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
          <li>On your turn, ROLL a franchise and a season, then draft one player who played for them that year.</li>
          <li>Each team fills its own {POSITIONS.length} positions. Players must be eligible for the position they fill.</li>
          <li>Once a player is drafted (in any season), they&apos;re off the board for everyone.</li>
          <li>
            Max {RULES.maxOverseas} overseas each. You can skip only when nobody fits, and each team has {RULES.maxRolls} rolls.
          </li>
          <li>
            Don&apos;t like a roll? Each team has {RULES.maxRerolls} rerolls per draft. A reroll keeps your turn and doesn&apos;t use
            up a roll.
          </li>
          <li>When every XI is complete, the highest team rating wins.</li>
        </ul>
      </aside>
    </div>
  );
}
