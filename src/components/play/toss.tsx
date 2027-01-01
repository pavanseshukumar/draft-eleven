"use client";

import { useEffect, useState } from "react";
import { SideMark } from "@/components/ui/row";
import { useSideColor } from "@/components/ui/side-colors";
import { PARTY } from "@/domain/config/game-config";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";

const TOTAL_MS = PARTY.tossSeconds * 1000;
/** The rest of the time is for reading who it landed on. */
const SPIN_MS = 2_500;
/** Names it passes before it settles. */
const MIN_STEPS = 12;

/**
 * Shows everyone who starts: a marker runs down the names, slows and lands on the first side. It goes by
 * the time the match began, so phones in a room spin together and one that joins late sees the same end.
 */
export function Toss({ names, startedAt, viewer }: { /** In playing order, so the first one starts. */ names: string[]; /** By this device's clock. */ startedAt: number; viewer?: number | null }) {
  // Not in playing order, which would give it away.
  const shown = names.map((name, side) => ({ name, side })).sort((a, b) => a.name.localeCompare(b.name));
  const n = names.length;
  const steps = Math.ceil(MIN_STEPS / n) * n + shown.findIndex((p) => p.side === 0);
  const [step, setStep] = useState(() => stepAt(Date.now() - startedAt, steps));

  useEffect(() => {
    let last = stepAt(Date.now() - startedAt, steps);
    const id = setInterval(() => {
      const next = stepAt(Date.now() - startedAt, steps);
      if (next !== last && next !== null) play(next < steps ? "tick" : viewer === 0 ? "turn" : "pick");
      last = next;
      setStep(next);
      if (next === null) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [startedAt, steps, viewer]);

  const landed = step === steps;
  const color = useSideColor(landed ? 0 : null);
  if (step === null) return null;
  return (
    <div data-side={color} className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-tint p-6 text-ink">
      <p role="status" className="max-w-full text-center text-3xl font-semibold wrap-anywhere">{landed ? (viewer === 0 ? `You start, ${names[0]}` : `${names[0]} starts`) : "Who starts?"}</p>
      <ul aria-hidden="true" className="mt-8 w-full max-w-xs space-y-1.5">
        {shown.map(({ name, side }, i) => {
          const on = i === step % n;
          return (
            <li key={side} className={cn("flex items-center gap-3 rounded-full p-1.5 pr-5 transition-[scale,opacity] duration-200", on ? "bg-ink text-white" : "bg-white/50", landed && (on ? "scale-105" : "opacity-45"))}>
              <SideMark side={side} name={name} />
              <span className="min-w-0 flex-1 truncate text-lg font-semibold">{name}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** How many names the marker has passed, fast at first and then slower. Null once the toss is over. */
function stepAt(elapsed: number, steps: number): number | null {
  if (elapsed >= TOTAL_MS) return null;
  const left = 1 - Math.min(1, Math.max(0, elapsed) / SPIN_MS);
  return Math.floor((1 - left ** 2) * steps);
}
